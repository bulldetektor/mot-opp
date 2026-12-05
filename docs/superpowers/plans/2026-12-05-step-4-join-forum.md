# Step 4: Join a forum — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** People join a forum with double opt-in through the sign-in e-mail, signed-in people follow and unfollow with one click, and `/me` has a switch per forum; Turnstile guards the join form and `/log-in`.

**Architecture:** No e-mail of our own: the join form calls Supabase `signInWithOtp` (via the `sign-in` slice) with `next=/{slug}/join/confirm?source=…`. `/auth/confirm` recognises that `next`, and after a successful `verifyOtp` calls `follow_forum` in the same POST, so one press signs in and subscribes. Memberships are written only through two `security definer` SQL functions. Routes compose the slices `sign-in`, `join-forum` and `follow-forum`; no slice imports another.

**Tech Stack:** As step 3, plus Cloudflare Turnstile (browser script `challenges.cloudflare.com/turnstile/v0/api.js`, server `siteverify`). No new npm dependency.

**Spec:** [../specs/2026-12-05-step-4-join-forum-design.md](../specs/2026-12-05-step-4-join-forum-design.md) (approved 2026-12-05). Parent spec §4, §6, §13: [../specs/2026-11-25-motopp-design.md](../specs/2026-11-25-motopp-design.md).

## Global Constraints

- Branch `step-4-join-forum` (exists; the design doc is its first commit). Commits as the user's private gmail identity, signed; push as bulldetektor (`GH_TOKEN=$(gh auth token --user bulldetektor)`). English code, Norwegian bokmål UI.
- All URLs English: `/[forum]/join`, `/[forum]/join/confirm`, `/[forum]/join/confirmed`, `?source=`.
- Links never mutate on GET. GET of the e-mail link leaves the person signed out and not a member.
- Same on-screen answer for known and unknown addresses.
- No name or personal data in URLs. The name travels in `signInWithOtp` `options.data`.
- `source`: lowercase, `^[a-z0-9-]{1,32}$`, otherwise `signup`. Fixed values: forum page form `signup`, «Andre forum» `cross-forum`, `/me` switches `me`, signed-in «Følg» = the page's `source` (default `signup`).
- Turnstile: public `PUBLIC_TURNSTILE_SITE_KEY` (production `0x4AAAAAAGhpounZmJYqE4DC`), private `TURNSTILE_SECRET_KEY` (never in the repo). Local/CI test keys: site `1x00000000000000000000AA`, secret `1x0000000000000000000000000000000AA` (always pass).
- E-mail template copy (both Magic Link and Confirm signup): subject and heading «Bekreft e-postadressen din på MøtOpp», link text «Bekreft». The link shape from step 3 is unchanged.
- Local data: `supabase/seed.sql` has active `ksuitf`, `testforum` and inactive `arkivert`.

## Review Focus

1. **Mail scanner opens the join link** → no membership, not signed in; the link still works → e2e in Task 4.
2. **Edited `next` or `source`** (`/arkivert/join/confirm`, `?source=<b>`, `/ksuitf/join/confirm?source=qr&x=1`) → inactive/unknown forum signs in to `/me` without membership; bad source becomes `signup` → unit tests (Task 3) + e2e for `arkivert` (Task 4).
3. **Known address joins with a different name** → profile name unchanged, same on-screen answer → e2e in Task 4.
4. **Turnstile missing, invalid, or siteverify unreachable** → no e-mail, «Vi klarte ikke å bekrefte at du er et menneske. Prøv igjen.», never a 500 → unit tests in Task 2.
5. **Double submit / repeated follow / unfollow when not following** → idempotent; a repeated follow keeps the original `consent_at` and `source` → pgTAP in Task 1.

---

### Task 1: `forum_memberships`, follow functions, name from sign-up

**Files:**

- Create: `supabase/migrations/<timestamp>_create_forum_memberships.sql` (`pnpm supabase migration new create_forum_memberships`)
- Create: `supabase/tests/forum_memberships.test.sql`
- Modify: `src/shared/supabase/database.types.ts` (regenerate: `pnpm db:types`)

**Interfaces:**

- Produces (SQL, callable by `authenticated` only):
  - `public.follow_forum(forum_slug text, member_source text) returns boolean` — `false` for unknown/inactive forum.
  - `public.unfollow_forum(forum_slug text) returns boolean` — `false` for unknown/inactive forum.
  - Table `public.forum_memberships`: `forum_id`, `profile_id`, `role`, `status`, `status_reason`, `consent_at`, `source`, `created_at`, `updated_at`; `authenticated` may select own rows only.
- Produces: `profiles.name` filled from `raw_user_meta_data->>'name'` when a profile is created.

- [ ] **Step 1: Write the failing pgTAP tests** in `supabase/tests/forum_memberships.test.sql`, same style as `profiles.test.sql` (set role and `request.jwt.claims` to act as a user). Cases:
  - `follow_forum('ksuitf','qr')` as user A → true; row `subscribed`, `role='member'`, `source='qr'`, `consent_at` not null, `status_reason` null.
  - Second `follow_forum('ksuitf','signup')` → true; `source` still `qr`, `consent_at` unchanged.
  - `unfollow_forum('ksuitf')` → `unsubscribed`, `status_reason='user'`; calling it again → no error, unchanged.
  - Follow again after unfollow → `subscribed`, new `consent_at` (> old), `status_reason` null, `source` = new value.
  - `follow_forum('arkivert','signup')` and `follow_forum('nope','signup')` → false, no row.
  - `follow_forum('ksuitf','Bad Source!')` → raises (check violation), no row.
  - User B selects `forum_memberships` → sees none of A's rows; `anon` selects → zero rows; `anon` executing `follow_forum` → permission denied.
  - `authenticated` direct `insert`/`update`/`delete` on `forum_memberships` → permission denied.
  - An organizer row (inserted as superuser, `role='organizer'`) followed again by its user → role stays `organizer`.
  - Insert into `auth.users` with `email_confirmed_at = now()` and `raw_user_meta_data = '{"name":"  Kari Nordmann  "}'` → `profiles.name = 'Kari Nordmann'`; a 150-char name → cut to 100; no `name` key → `''`.
- [ ] **Step 2: Run** `pnpm db:test` → the new file FAILS (relation/function does not exist).
- [ ] **Step 3: Write the migration.**
  - Table per the Interfaces block. Checks: `role in ('member','organizer','owner')` default `member`; `status in ('pending','subscribed','unsubscribed')`; `status_reason in ('user','hard_bounce','complaint')` nullable; `source ~ '^[a-z0-9-]{1,32}$'`; PK (`forum_id`, `profile_id`); FKs to `forums(id)` and `profiles(id)` `on delete cascade`; `created_at`/`updated_at` default `now()`.
  - RLS on; policy select `to authenticated using (profile_id = (select auth.uid()))`. `revoke all … from anon, authenticated`; `grant select` to `authenticated`; `grant all` to `service_role`.
  - Both functions `language plpgsql security definer set search_path = ''`, look up the forum with `is_active`, use `auth.uid()` (null → return false). `follow_forum`: `insert … on conflict (forum_id, profile_id) do update set status='subscribed', consent_at=now(), source=excluded.source, status_reason=null, updated_at=now() where forum_memberships.status <> 'subscribed'`. `unfollow_forum`: update to `unsubscribed`/`user`/`updated_at=now()` where `status <> 'unsubscribed'`. `revoke all on function … from public, anon`; `grant execute … to authenticated`.
  - `create or replace function public.handle_confirmed_user()` inserting `name = left(btrim(coalesce(new.raw_user_meta_data->>'name','')), 100)`; keep `on conflict (id) do nothing`.
- [ ] **Step 4: Run** `pnpm db:reset && pnpm db:test` → all pass. Then `pnpm db:types`.
- [ ] **Step 5: Commit** `feat(db): forum memberships with follow/unfollow functions`.

### Task 2: Turnstile, and on `/log-in`

**Files:**

- Create: `src/shared/turnstile/verify.ts`, `src/shared/turnstile/verify.test.ts`, `src/shared/turnstile/Turnstile.svelte`, `src/shared/testing/turnstile.ts`
- Modify: `src/env.ts`, `.env.example`, `src/routes/log-in/+page.server.ts`, `src/routes/log-in/+page.svelte`, `src/features/sign-in/LogInPage.svelte`, `src/shared/testing/mailpit.ts` (`requestLink` waits for Turnstile), `.github/workflows/ci.yml`, `README.md`

**Interfaces:**

- Produces: `verifyTurnstile(token: string, secret: string, remoteIp: string | null, fetchFn?: typeof fetch): Promise<boolean>`.
- Produces: `Turnstile.svelte` props `{ siteKey: string }`; renders the widget inside the parent `<form>`, which then posts `cf-turnstile-response`.
- Produces: `turnstileReady(page: Page): Promise<void>` — waits until `input[name="cf-turnstile-response"]` has a value.
- Produces: env `PUBLIC_TURNSTILE_SITE_KEY` (public) and `TURNSTILE_SECRET_KEY` (private), both required (`parseRequired`).
- Produces: `RequestResult` in `sign-in` gains `'bot_check_failed'`.

- [ ] **Step 1: Write failing unit tests** in `verify.test.ts` with a fake `fetchFn`:
  - POSTs to `https://challenges.cloudflare.com/turnstile/v0/siteverify` with form fields `secret`, `response`, `remoteip` (omitted when null) → `{ success: true }` gives `true`.
  - `{ success: false }` → `false`; empty token → `false` without calling fetch; fetch rejects → `false`; non-2xx → `false`; non-JSON body → `false`.
- [ ] **Step 2: Run** `pnpm test src/shared/turnstile` → FAIL.
- [ ] **Step 3: Implement** `verifyTurnstile`, and `Turnstile.svelte` (script tag with `async defer` in `<svelte:head>`, `<div class="cf-turnstile" data-sitekey={siteKey} data-language="nb">`). Add both env vars to `src/env.ts`; add the test keys to `.env.example` with a comment that production values come from the dashboard; add the same two lines to your local `.env`.
- [ ] **Step 4: Wire into `/log-in`.** Action reads `cf-turnstile-response`, calls `verifyTurnstile(token, TURNSTILE_SECRET_KEY, getClientAddress())` before `requestMagicLink`; on false return `fail(400, { result: 'bot_check_failed', email })`. `LogInPage` gets prop `siteKey` and shows «Vi klarte ikke å bekrefte at du er et menneske. Prøv igjen.» for that result. Logging: none (no personal data).
- [ ] **Step 5: e2e.** `requestLink` in `mailpit.ts` calls `turnstileReady(page)` before submitting. Add to `sign-in.e2e.ts`: removing the hidden response input before submit (`page.evaluate`) shows the bot-check message and Mailpit receives nothing for that address.
- [ ] **Step 6: Deploy config.** In `ci.yml`: deploy and preview jobs pass `--var "PUBLIC_TURNSTILE_SITE_KEY:${PUBLIC_TURNSTILE_SITE_KEY}"` from `vars.PUBLIC_TURNSTILE_SITE_KEY` and add it to the "Require repository variables" list. The secret is not passed by CI: it is a Worker secret set once by the user (README). README «Production checklist» gains: repo variable `PUBLIC_TURNSTILE_SITE_KEY=0x4AAAAAAGhpounZmJYqE4DC`; Worker secret `TURNSTILE_SECRET_KEY` (Cloudflare dashboard → Workers → motopp → Settings → Variables and Secrets → Add → Secret), both **before merge**.
- [ ] **Step 7: Run** `pnpm lint && pnpm check && pnpm test && pnpm build && pnpm test:e2e` → PASS.
- [ ] **Step 8: Commit** `feat(sign-in): Turnstile on /log-in`.

### Task 3: `join-forum` slice and the join form

**Files:**

- Create: `src/features/join-forum/{index.ts,index.server.ts,types.ts,source.ts,source.test.ts,join-path.ts,join-path.test.ts,validate-join-form.ts,validate-join-form.test.ts,load-join-target.server.ts,load-join-target.server.test.ts,JoinForm.svelte,JoinPage.svelte}`
- Create: `src/routes/[forum]/join/+page.server.ts`, `src/routes/[forum]/join/+page.svelte`
- Modify: `src/features/sign-in/request-magic-link.server.ts` (+ test), `src/routes/[forum]/+page.server.ts`, `src/routes/[forum]/+page.svelte`, `src/features/view-forum/ForumPage.svelte` (a slot/snippet for the join box), `supabase/templates/magic-link.html`, `supabase/config.jsonc` (subjects), existing e2e that assert the old subject/link text

**Interfaces:**

- Consumes: `requestMagicLink`, `verifyTurnstile`, `Turnstile.svelte` (Task 2).
- Produces (from `#features/join-forum`, pure, client-safe):
  - `parseSource(raw: string | null): string`
  - `joinConfirmPath(slug: string, source: string): string` → `/${slug}/join/confirm?source=${source}`
  - `parseJoinConfirmPath(next: string): { slug: string; source: string } | null` — accepts exactly `/{slug}/join/confirm` with optional single `?source=` (slug per the forums check `^[a-z0-9]+(-[a-z0-9]+)*$`); missing source → `signup`; invalid source or any other query → `null`.
  - `JoinForm.svelte` props `{ forumName: string; slug: string; source: string; siteKey: string; form?: JoinFormState }`, posting to `/${slug}/join?/join`.
- Produces (from `#features/join-forum/server`):
  - `validateJoinForm(form: FormData): { ok: true; email: string; name: string } | { ok: false; errors: JoinFormErrors }` — `JoinFormErrors = { email?: string; name?: string; consent?: string }`. Name trimmed, 1–100 chars, required; consent checkbox `consent=yes` required; email only non-empty here (its shape is checked by `requestMagicLink`, which answers `invalid_email` → «Skriv en gyldig e-postadresse.»).
  - `loadJoinTarget(db: Db, slug: string): Promise<{ slug: string; name: string } | null>` — active forums only.
- Produces: `requestMagicLink(db, email, siteUrl, next, data?: { name: string })` — passes `options.data` when given.

- [ ] **Step 1: Write failing unit tests.**
  - `parseSource`: `'qr'`→`'qr'`; `'QR'`→`'qr'`; `null`/`''`/`'a b'`/`'<b>'`/33 chars → `'signup'`.
  - `parseJoinConfirmPath`: `/ksuitf/join/confirm?source=qr` → `{ slug:'ksuitf', source:'qr' }`; `/ksuitf/join/confirm` → source `signup`; `/me`, `/ksuitf/join`, `/KSUITF/join/confirm`, `/ksuitf/join/confirm?source=qr&x=1`, `/ksuitf/join/confirm?source=Bad!`, `//evil/join/confirm` → `null`. Round-trip with `joinConfirmPath`.
  - `validateJoinForm`: missing name → `errors.name = 'Skriv navnet ditt.'`; 101-char name → `'Navnet kan ha høyst 100 tegn.'`; no consent → `errors.consent = 'Du må samtykke for å bli med.'`; empty email → `errors.email = 'Skriv e-postadressen din.'`; valid → trimmed values.
  - `requestMagicLink` test: with `data` → `signInWithOtp` called with `options.data = { name }`; without → no `data` key.
  - `loadJoinTarget`: as `load-forum.server.test.ts` style with a fake db; inactive/unknown → `null`.
- [ ] **Step 2: Run** `pnpm test src/features/join-forum src/features/sign-in` → FAIL.
- [ ] **Step 3: Implement** the functions above and `index.ts`/`index.server.ts` exports.
- [ ] **Step 4: Route `/[forum]/join`.** `load`: `loadJoinTarget` (404 if null), `source = parseSource(url.searchParams.get('source'))`, `siteKey`, `signedIn = !!locals.user` (Task 5 adds following state). Action `join`: Turnstile check (fail → `bot_check_failed`) → `validateJoinForm` (fail 400 with errors and values except consent) → `requestMagicLink(locals.db, email, PUBLIC_SITE_URL, joinConfirmPath(slug, source), { name })` → `{ result: 'sent' }` / `fail(429, { result: 'rate_limited' })` / `fail(400, { result: 'invalid_email' })`. `source` comes from a hidden form field and is re-parsed with `parseSource`.
- [ ] **Step 5: UI.** `JoinPage.svelte`: heading «Bli med i {forum}», short text, `JoinForm`. `JoinForm`: fields «E-post», «Navn», checkbox «Ja, jeg vil få e-post om møter i {forum}.», Turnstile, button «Bli med» (same button classes as `LogInPage`). After `sent`: «Sjekk e-posten din. Vi har sendt deg en lenke for å bekrefte.» (identical for every address); `rate_limited`: «Vent litt før du ber om en ny lenke.». `/[forum]` shows `JoinForm` (source `signup`) under the description for signed-out visitors via the snippet in `ForumPage`; its load adds `siteKey` and `signedIn`.
- [ ] **Step 6: E-mail template copy.** In `magic-link.html` change `<title>`, `<h1>` and link text per Global Constraints and the intro to «Trykk på lenken for å bekrefte e-postadressen din. Lenken kan bare brukes én gang og utløper om en time.»; in `config.jsonc` set both template subjects to «Bekreft e-postadressen din på MøtOpp». Update existing e2e/helpers that match the old subject or «Logg inn på MøtOpp» link text. Restart the stack (`pnpm db:stop && pnpm db:start && pnpm db:env`) so Auth reloads templates.
- [ ] **Step 7: e2e** `src/features/join-forum/join-forum.e2e.ts` (form part only; the confirm flow is Task 4): signed out on `/ksuitf/join?source=qr` → form visible with consent text naming «KSU IT-Forum»; submit without consent → error, no mail; valid submit → «Sjekk e-posten din», Mailpit has one mail whose link has `next` decoding to `/ksuitf/join/confirm?source=qr`; `/ksuitf` shows the form; `/arkivert/join` → 404.
- [ ] **Step 8: Run** full suite (`pnpm lint && pnpm check && pnpm test && pnpm test:e2e`) → PASS.
- [ ] **Step 9: Commit** `feat(join-forum): join form sends a confirmation link`.

### Task 4: One press confirms and subscribes; «Andre forum»

**Files:**

- Create: `src/features/follow-forum/{index.ts,index.server.ts,types.ts,follow.server.ts,follow.server.test.ts,list-forums.server.ts,list-forums.server.test.ts,OtherForums.svelte}`
- Create: `src/features/join-forum/JoinedPage.svelte`, `src/routes/[forum]/join/confirm/+page.server.ts`, `src/routes/[forum]/join/confirmed/{+page.server.ts,+page.svelte}`
- Modify: `src/routes/auth/confirm/+page.server.ts`, `src/routes/auth/confirm/+page.svelte`, `src/features/sign-in/ConfirmPage.svelte`, `join-forum.e2e.ts`

**Interfaces:**

- Consumes: `follow_forum`/`unfollow_forum` (Task 1), `parseJoinConfirmPath`, `loadJoinTarget` (Task 3), `confirmMagicLink`.
- Produces (from `#features/follow-forum/server`):
  - `followForum(db: Db, slug: string, source: string): Promise<boolean>` — rpc `follow_forum`; throws on rpc error.
  - `unfollowForum(db: Db, slug: string): Promise<boolean>` — rpc `unfollow_forum`; throws on rpc error.
  - `listForumsWithFollowing(db: Db, userId: string): Promise<ForumFollowing[]>` — `ForumFollowing = { slug: string; name: string; following: boolean }`, all active forums ordered by name, `following` = own row with `status='subscribed'`.
- Produces: `OtherForums.svelte` props `{ forums: ForumFollowing[] }` — checkboxes `name="slug"`, button «Følg valgte», posts `?/followOthers`; renders nothing when `forums` is empty.
- Produces: `ConfirmPage.svelte` gains optional props `heading?: string`, `buttonLabel?: string` (defaults = step 3 copy).

- [ ] **Step 1: Write failing unit tests** for `followForum`/`unfollowForum` (fake db: rpc name and args `{ forum_slug, member_source }`, boolean passthrough, error → throws) and `listForumsWithFollowing` (merges forums and memberships; unsubscribed → `following:false`).
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.**
- [ ] **Step 4: `/auth/confirm` composition.**
  - `load`: `join = parseJoinConfirmPath(next)`; if set, `target = await loadJoinTarget(locals.db, join.slug)`; pass `heading: «Bekreft medlemskap i {name}»`, `buttonLabel: «Bekreft»` when `target`.
  - `action`: after `confirmMagicLink` returns `signed_in`: if `join` and `await followForum(locals.db, join.slug, join.source)` → `redirect(303, '/' + join.slug + '/join/confirmed')`; if follow returns false → `redirect(303, '/me')`; otherwise unchanged step 3 behaviour. A thrown follow error is logged (`console.error('Could not follow forum after sign-in')`, no address) and redirects to `/me` (the person is signed in; they can follow from there).
- [ ] **Step 5: `/[forum]/join/confirm`**: `load` redirects 303 to `/[forum]/join` (keeps `?source=`). **`/[forum]/join/confirmed`**: signed out → `/log-in?next=…`; not subscribed to this forum → `/[forum]`; else `JoinedPage` («Du er med i {forum}!», link to the forum page) plus `OtherForums` with all other active forums not followed. Action `followOthers`: for each submitted `slug` → `followForum(db, slug, 'cross-forum')`; return `{ followed: names }` → «Du følger nå også {names}.». `cache-control: private, no-store` via `locals.setHeadersOnce`.
- [ ] **Step 6: e2e** in `join-forum.e2e.ts`:
  - New address joins `/ksuitf/join?source=qr` → GET the e-mail link → page says «Bekreft medlemskap i KSU IT-Forum»; still signed out (`/me` redirects to `/log-in`) → POST «Bekreft» → `/ksuitf/join/confirmed`, «Du er med i KSU IT-Forum!»; `/me` shows the name typed in the form; «Testforum» listed under «Andre forum»; tick it, «Følg valgte» → «Du følger nå også Testforum.».
  - Known address (signed in once via `signIn`, name set on `/me` to «Ola»), signs out, joins with name «Noen Andre» → same on-screen answer → confirm → name on `/me` still «Ola».
  - A link whose `next` was edited to `/arkivert/join/confirm` (build the URL from the mail's `token_hash`) → after «Logg inn» lands on `/me`, no error.
- [ ] **Step 7: Run** full suite → PASS. **Step 8: Commit** `feat(join-forum): one press confirms membership and signs in`.

### Task 5: Follow for signed-in people and switches on `/me`

**Files:**

- Create: `src/features/follow-forum/{FollowBox.svelte,ForumSwitches.svelte,follow-forum.e2e.ts}`
- Modify: `src/routes/[forum]/join/+page.server.ts` (+ `.svelte`), `src/routes/[forum]/+page.server.ts` (+ `.svelte`), `src/routes/me/+page.server.ts`, `src/routes/me/+page.svelte`, `src/features/edit-profile/ProfilePage.svelte` (form `action="?/save"`), `src/features/edit-profile/edit-profile.e2e.ts` if it depends on the default action

**Interfaces:**

- Consumes: `followForum`, `unfollowForum`, `listForumsWithFollowing` (Task 4).
- Produces: `FollowBox.svelte` props `{ slug: string; forumName: string; following: boolean; source: string }` — «Følg {forum}» (POST `/${slug}/join?/follow`, hidden `source`) or «Du følger {forum}» + «Slutt å følge» (POST `/${slug}/join?/unfollow`).
- Produces: `ForumSwitches.svelte` props `{ forums: ForumFollowing[] }` — one form per forum, `role="switch"`-styled button with `aria-checked`, label «Følger»/«Følger ikke», POST `?/follow` or `?/unfollow` with hidden `slug`.

- [ ] **Step 1: Routes.** `/[forum]/join` and `/[forum]` loads add `following` for signed-in users (from `listForumsWithFollowing` filtered to the slug, or a direct own-row select — builder's choice) and render `FollowBox` instead of `JoinForm` when signed in. `/[forum]/join` actions `follow` (source = `parseSource(form.source)`) and `unfollow`; both require a user (else 303 `/log-in?next=/{slug}`) and redirect 303 back to the `Referer` path if it is `/{slug}` or `/{slug}/join`, else `/{slug}`.
- [ ] **Step 2: `/me`.** Rename the default action to `save` (ProfilePage form `action="?/save"`); add actions `follow` (source `me`) and `unfollow` reading `slug`; load adds `forums: await listForumsWithFollowing(locals.db, locals.user.id)`; page renders section «Forum» with `ForumSwitches` under the profile form.
- [ ] **Step 3: e2e** `follow-forum.e2e.ts`: signed in, `/testforum` → «Følg Testforum» → «Du følger Testforum»; «Slutt å følge» → «Følg Testforum» again; on `/me` the «Testforum» switch shows «Følger ikke» → press → «Følger»; `/testforum` then shows «Du følger Testforum». `arkivert` is not listed on `/me`. Existing edit-profile e2e still passes.
- [ ] **Step 4: Run** full suite → PASS. **Step 5: Commit** `feat(follow-forum): follow buttons and /me switches`.

### Task 6: Docs and production checklist

**Files:**

- Modify: `docs/superpowers/plans/2026-11-28-motopp-veikart.md` (step 4 row: remove «avmelding» link and `shared/tokens`; step 7 row: add «avmeldingslenke» and `shared/tokens`), `README.md`

- [ ] **Step 1:** Roadmap edit as above; note under the table: «Steg 4 sender ingen forum-e-post; signerte lenker og avmeldingslenke kommer med første forum-e-post i steg 7.»
- [ ] **Step 2:** README: describe the join flow in the sign-in section (one e-mail, one press, `source`), and extend «Production Auth checklist» with: hosted templates' new subject and copy (paste `magic-link.html` again into both), Turnstile repo variable and Worker secret (from Task 2).
- [ ] **Step 3:** `pnpm lint` → PASS. **Commit** `docs: step 4 join flow and production checklist`.
