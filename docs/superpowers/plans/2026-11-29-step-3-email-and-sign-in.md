# Step 3: E-mail provider decision and sign-in — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Decide the e-mail provider on evidence (spec §16.0), and let a person sign in with a magic link and edit their profile on `/me`.

**Architecture:** Two independent parts. **Part A** is a time-boxed spike against real Scaleway Transactional Email (TEM) that ends in a decision record; its code is throwaway and never merged. **Part B** builds sign-in on Supabase Auth and is provider-independent: locally every e-mail goes to the stack's Mailpit; in production Supabase Auth sends through the SMTP account chosen in Part A. The magic link goes to our own confirmation page, and the sign-in happens on a button press (POST), so mail scanners that open links cannot use up the link (spec §5, Supabase's "email prefetching" guidance). Sessions use `@supabase/ssr` cookies; `locals.db` becomes the signed-in user's client, so RLS sees `authenticated`.

**Tech Stack:** As step 2, plus `@supabase/ssr`. Spike only: Scaleway TEM API, Scaleway Topics and Events (SNS-compatible webhooks), `@peculiar/x509` (certificate chain check on Workers).

**Spec:** [../specs/2026-11-25-motopp-design.md](../specs/2026-11-25-motopp-design.md) §4 `profiles`, §5, §6 `/me`, §8, §10, §12, §13, §16.0. Roadmap step 3: [2026-11-28-motopp-veikart.md](2026-11-28-motopp-veikart.md).

## Global Constraints

- Branches: `spike/email-provider` (Part A, never merged; only the decision record is cherry-picked to the step branch) and `step-3-sign-in` (Part B). Commits as the user's private identity; push as bulldetektor; English code, Norwegian bokmål UI.
- **The `EmailSender` interface moves to step 4**, the first step that sends e-mail from our own code. In step 3, only Supabase Auth sends e-mail.
- Secrets (Scaleway API keys, SMTP password, test inbox address) never go in the repo; spike values live in `.env` (gitignored) or GitHub secrets.
- `profiles` columns exactly spec §4: `id` (= `auth.users.id`), `email` (unique), `name`, `company` (nullable), `created_at`.
- The response to «send me a link» is identical whether or not the address is known (spec §6: does not reveal who is a member).
- Redirect targets after sign-in are same-origin paths only (no open redirect; reuse the rule from `#shared/url/lowercase-redirect.ts`: collapse leading slashes and backslashes).
- Sign-in links never sign in on GET.
- **All URLs are English** (user ruling 2026-12-05): paths and query parameters, e.g. `/log-in`, `/log-out`, `/auth/confirm`, `/me`, `/[forum]/join`, `/privacy`, `?next=`, `?source=`. UI copy stays Norwegian bokmål.

## Review Focus

1. **Mail scanner opens the link first** (Outlook Safe Links, Defender) → the link still works for the person: GET only shows a page, sign-in happens on POST → e2e asserts that a GET leaves the person signed out and the link usable (Task B3).
2. **Expired, reused or tampered link** → Norwegian page «Lenken er ugyldig eller utløpt» with «Send meg en ny lenke», never a raw Supabase error → e2e (Task B3).
3. **`?next=` used for phishing** (`//evil.example`, `https://evil.example`, `/\evil`) → after sign-in always a same-origin path, else `/me` → unit tests (Task B2).
4. **Someone reads or edits another person's profile, or changes their own e-mail via the API** → RLS/column grants deny → pgTAP (Task B1).
5. **E-mail flooding / rate limits** (same address requested repeatedly) → friendly «Vent litt før du ber om en ny lenke.» instead of an error page; same text for known and unknown addresses → e2e with Supabase's per-address limit (Task B3).

---

## Part A — E-mail provider spike (needs the user; time box: one session)

**Known from Scaleway's docs (github.com/scaleway/docs-content, read 2026-11-29):** SMTP `smtp.tem.scaleway.com`, ports 587 (STARTTLS) / 465 or 2465 (TLS), user = Project ID, password = API secret key. Region `fr-par` only. Default quota 10,000 e-mails/month, no hourly cap since 2023; new accounts may get stricter limits. Webhooks are delivered through Topics and Events (SNS-compatible) to an HTTPS subscription; event types include `email_queued`, `email_delivered`, `email_dropped`, `email_deferred`, `email_mailbox_not_found`, `email_spam`, `email_blocklisted`, `blocklist_created`; payloads carry `email_id`, `email_to`, `type`, `created_at`. Messages are signed (SNS `Signature` + `SigningCertURL`); the certificate must be validated against Scaleway's CA chain (`https://messaging.s3.fr-par.scw.cloud/fr-par/sns/sns-trust-chain.pem`, valid to 2032) and rotates at least yearly. There is a blocklist API (relevant for GDPR deletion, spec §10).

**Open questions the spike must answer (decision criteria):**

1. Does a message to a real Gmail and Outlook inbox arrive in the inbox (not spam), with SPF, DKIM and DMARC all `pass`?
2. Does the send API return an id that equals `email_id` in the webhook events (needed for `email_log.provider_message_id`)?
3. Do `email_delivered` and a bounce (`email_mailbox_not_found` or `email_dropped`) actually reach an HTTPS endpoint on our Worker, and can the subscription be confirmed?
4. Can the SNS signature, including the CA-chain check, be verified inside a Cloudflare Worker with a small, maintained library? (If not: is a fallback acceptable, e.g. a long random secret in the subscription URL plus re-fetching the event from the TEM API by `email_id`?)
5. Do Supabase Auth magic links sent through TEM SMTP arrive like question 1?
6. Any account limits that would stop sending one invitation to ~150 members at once?

If 1–5 hold → Scaleway. If 3 or 4 fail → evaluate Resend (webhooks signed with Svix HMAC; free tier 100/day, which blocks a 150-member send) and Brevo against the same criteria before step 4.

### Task A1 (user): accounts and DNS

- [ ] Scaleway account (private), Project «motopp», TEM domain `post.motopp.no` in `fr-par`.
- [ ] DNS for `post.motopp.no` as TEM shows it (SPF, DKIM, MX, DMARC `p=none`). This needs to know where `motopp.no`'s DNS is hosted (expected: Cloudflare) — confirm with the user.
- [ ] IAM API key with TEM and Topics and Events permissions; give the values to the agent through `.env` locally, never in chat or the repo.
- [ ] A test inbox in Gmail and one in Outlook/Hotmail the user controls.

### Task A2: send and inspect (throwaway, `spike/email-provider`)

- [ ] `scripts/spike/tem-send.ts`: POST to the TEM send API (`/transactional-email/v1alpha1/regions/fr-par/emails`, header `X-Auth-Token`) from `ksuitf@post.motopp.no`, HTML + text, to each test inbox; print the returned id(s).
- [ ] User reports: inbox or spam; «Show original» → SPF/DKIM/DMARC results. Record in the decision draft.

### Task A3: webhooks end to end

- [ ] Throwaway route `src/routes/api/spike/tem-webhook/+server.ts` that logs the raw body and headers and, for `Type: SubscriptionConfirmation`, logs the `SubscribeURL`. Deploy as a preview version (`wrangler versions upload`), watch with `wrangler tail`. No third-party request bins: payloads contain recipient addresses.
- [ ] Create a topic and HTTPS subscription to the preview URL; confirm it; create the TEM webhook (`POST …/regions/fr-par/webhooks` with `domain_id`, `project_id`, `event_types`, `sns_arn`) for all event types above.
- [ ] Send to a test inbox (expect `email_queued`, `email_delivered`) and to a non-existent mailbox at a big provider (expect `email_mailbox_not_found` or `email_dropped`). Compare `email_id` with the send API's id.
- [ ] Prototype signature verification in the route: fetch `SigningCertURL` (only from the expected Scaleway host), validate it against the CA chain with `@peculiar/x509`, rebuild the SNS string-to-sign, verify with WebCrypto. Record whether it works on workerd and how big the dependency is.

### Task A4: Supabase Auth through TEM SMTP

- [ ] User sets custom SMTP in the hosted Supabase project (host/port/user/password above; sender `MøtOpp <no-reply@post.motopp.no>`) and raises the auth e-mail rate limit to a sane value (e.g. 30/hour).
- [ ] Request a magic link for a test inbox via the hosted Auth API; user reports arrival and SPF/DKIM/DMARC.

### Task A5: decision record

- [ ] `docs/decisions/0001-email-provider.md`: context (spec §8), the six answers with evidence, decision, consequences for step 4 (webhook authentication approach, `provider_message_id` source, quotas, cost), and how to undo it. Cherry-pick this commit onto `step-3-sign-in`. Delete the spike preview version and the throwaway route; keep the branch unmerged.

---

## Part B — Sign-in (local, provider-independent)

### Task B1: `profiles` table, trigger and RLS

**Interfaces:**

- Produces: `public.profiles`; trigger function `public.handle_confirmed_user()` (security definer, `search_path = ''`) creating a profile when a user's e-mail becomes confirmed — `after insert` (row already confirmed) and `after update of email_confirmed_at` (null → not null), `on conflict (id) do nothing`; a second trigger keeps `profiles.email` in sync when `auth.users.email` changes. Regenerated types.
- Columns: `id uuid primary key references auth.users(id) on delete cascade`, `email text not null unique`, `name text not null default '' check (char_length(name) <= 100)`, `company text check (char_length(company) <= 100)`, `created_at timestamptz not null default now()`.
- RLS: policy select/update `to authenticated using (id = (select auth.uid()))`. `revoke all … from anon, authenticated`; `grant select (id, email, name, company, created_at) to authenticated`; `grant update (name, company) to authenticated`; full rights to `service_role`.

- [ ] **Step 1: pgTAP first** (`supabase/tests/profiles.test.sql`), creating users by inserting into `auth.users` as `postgres` inside the test transaction:
  - confirmed user inserted → profile with same id and email; unconfirmed user → no profile; then `update auth.users set email_confirmed_at = now()` → profile created; confirming twice does not fail.
  - changing `auth.users.email` updates `profiles.email`.
  - as `authenticated` with `set local request.jwt.claims = '{"sub":"<A>","role":"authenticated"}'`: sees only own row; `update profiles set name = 'Ny'` affects own row only (row count 1, B unchanged); `update profiles set email = 'x@y.no'` → 42501; `insert` → 42501; `delete` → 42501.
  - as `anon`: `select` → 42501.
  - `name` of 101 characters → 23514.
- [ ] **Step 2–4:** FAIL → migration `create_profiles` → PASS + break-check → `pnpm db:types`. Commit `feat(db): profiles created on e-mail confirmation, own-row RLS`.

### Task B2: session-aware Supabase client and safe redirects

**Interfaces:**

- `createRequestDb(url, key, cookies: { getAll(): {name, value}[]; set(name, value, options): void }, setHeaders: (h: Record<string,string>) => void): Db` in `#shared/supabase/client.ts` using `createServerClient` from `@supabase/ssr` (cookie `path: '/'`, `httpOnly`, `secure` except on `http://localhost`, `sameSite: 'lax'`), keeping `db: { retry: false, timeout: 5_000 }`; auth options are left to `@supabase/ssr`, which stores the session in the cookies above. The `headers` passed to `setAll` (no-store cache headers) are applied to the response.
- `hooks.server.ts`: `event.locals.db = createRequestDb(…)`; `event.locals.user = await getUser(event.locals.db)` where `getUser` uses `db.auth.getClaims()` and returns `{ id: string; email: string } | null` (no network call when there is no session cookie).
- `App.Locals { db: Db; user: { id: string; email: string } | null }`.
- `safeNextPath(raw: string | null, fallback = '/me'): string` in `#shared/url/safe-next.ts`: returns a same-origin path (must start with a single `/`, no `\`, no scheme, no control characters), else `fallback`.

- [ ] **Step 1: Tests:** `safeNextPath('/me')` → `/me`; `'/ksuitf?source=qr'` kept; `null`, `''`, `'//evil.example'`, `'/\\evil'`, `'https://evil.example'`, `'javascript:alert(1)'`, `'/me\r\nX: y'` → `/me`. `getUser` with a stub whose `getClaims` returns `{ data: { claims: { sub, email } } }` → `{ id, email }`; returns null on `{ data: null }` or error.
- [ ] **Step 2–4:** FAIL → implement (`pnpm add @supabase/ssr`) → PASS; existing e2e still green (anonymous pages unchanged). Commit `feat(shared): cookie session client and safe redirect paths`.

### Task B3: `sign-in` slice: `/log-in`, `/auth/confirm`, `/log-out`

**Interfaces:**

- Reserved slugs follow the English routes: a new migration `english_reserved_slugs` replaces the forum slug check list with `admin`, `api`, `auth`, `join`, `log-in`, `log-out`, `me`, `privacy`, `_app` and the event list with `admin`, `join`, `calendar`; update `forums.test.sql` and `events.test.sql` to match (old Norwegian names no longer reserved). Rename the existing `?kilde=qr` examples in code and tests (`view-forum.e2e.ts`, `lowercase-redirect.test.ts`, the comment in `hooks.server.ts`) to `?source=qr`.
- Local auth config (`supabase/config.jsonc`): `auth.site_url = "http://localhost:4173"`, `additional_redirect_urls = ["http://localhost:4173/**", "http://localhost:5173/**"]`, `auth.email.max_frequency` left at the default per-address limit, template `auth.email.template.magic_link` with `subject` «Logg inn på MøtOpp» and `content_path` `./supabase/templates/magic-link.html` (verified 2026-11-29: the experimental stack accepts `content_path`). Template link: `{{ .RedirectTo }}&token_hash={{ .TokenHash }}&type=email` (RedirectTo already carries `?next=`), Norwegian copy, plain and safe.
- `requestMagicLink(db: Db, email: string, siteUrl: string, next: string): Promise<'sent' | 'rate_limited' | 'invalid_email'>` — trims and lowercases e-mail, basic format check, `signInWithOtp({ email, options: { emailRedirectTo: \`${siteUrl}/auth/confirm?next=${encodeURIComponent(next)}\`, shouldCreateUser: true } })`; maps 429 / `over_email_send_rate_limit`and the per-address limit to`rate_limited`; every other outcome (including unknown address) → `sent`; logs unexpected errors with code/message.
- `confirmMagicLink(db: Db, tokenHash: string): Promise<'signed_in' | 'invalid'>` — `verifyOtp({ token_hash, type: 'email' })`.
- Routes: `/log-in` (form + action), `/auth/confirm` (GET: page with button «Logg inn» and the hidden token; POST action: confirm → 303 to `safeNextPath(next)`; invalid → page «Lenken er ugyldig eller utløpt» with link «Send meg en ny lenke» to `/log-in`), `/log-out` (POST only → `signOut()` → 303 `/`). Header in `SiteShell`: «Logg inn» when signed out, «Min side» + «Logg ut» (a POST form) when signed in; `+layout.server.ts` passes `signedIn: boolean`.
- Production config (user, via dashboard after Part A): Site URL `https://motopp.no` (or the workers.dev URL until the domain is live), redirect URLs, the same template, SMTP from Part A.

- [ ] **Step 1: Tests.** Unit: `requestMagicLink` maps a stub 429 to `rate_limited`, an unknown-user error to `sent`, `' Ola@Example.NO '` is sent as `ola@example.no`, `'ikke-epost'` → `invalid_email` without calling Supabase. e2e (`sign-in.e2e.ts`, Mailpit via `MAILPIT_URL` from `supabase status`, written to `.env` by `pnpm db:env`; helper reads `GET /api/v1/message/latest` and extracts the link):
  - request link for a fresh address → «Sjekk e-posten din» text; Mailpit has a message with subject «Logg inn på MøtOpp»;
  - GET the link → page with «Logg inn» button, header still says «Logg inn» (not signed in);
  - press the button → lands on `/me`, header shows «Min side» and «Logg ut»;
  - reuse the same link → «Lenken er ugyldig eller utløpt» + «Send meg en ny lenke»; tampered `token_hash` → same page;
  - link with `next=//evil.example` → lands on `/me`;
  - request twice within the per-address window → «Vent litt før du ber om en ny lenke.»; the on-screen text for a never-seen address equals the text for an existing one;
  - «Logg ut» → header «Logg inn», `/me` redirects to `/log-in?next=%2Fme`.
- [ ] **Step 2–4:** FAIL → implement → PASS + screenshots (375/1280) of `/log-in`, the confirmation page, the invalid-link page. Commit `feat(sign-in): magic-link sign-in with confirmation page`.

### Task B4: `edit-profile` slice: `/me`

**Interfaces:**

- `loadProfile(db: Db): Promise<{ email: string; name: string; company: string | null }>` (own row via RLS); `saveProfile(db: Db, form: FormData): Promise<{ ok: true } | { ok: false; errors: { name?: string; company?: string } }>` — trims; `name` required, ≤ 100; `company` optional, ≤ 100, empty → null.
- Route `/me`: not signed in → 303 `/log-in?next=%2Fme`; shows e-mail (read-only, with note «E-postadressen brukes til innlogging.»), form for name and company, «Lagre» → «Lagret.» Copy for later steps («Mine forum», «Mine påmeldinger», «Last ned mine data», «Slett profilen min») is **not** added yet.

- [ ] **Step 1: Tests.** Unit: `saveProfile` validation messages («Skriv inn navnet ditt.», «Navnet kan være maks 100 tegn.», «Firma kan være maks 100 tegn.»). e2e (`edit-profile.e2e.ts`, signs in via the Mailpit helper): `/me` signed out → redirect with `neste`; signed in → e-mail shown; save name «Kari Nordmann» and company «Kontoret AS» → «Lagret.» and values persist after reload; empty name → error and nothing saved; a second user cannot see the first user's name (separate browser context).
- [ ] **Step 2–4:** FAIL → implement → PASS. Full local run. Commit `feat(edit-profile): profile page at /me`. Push, PR, CI, final review.

### Task B5: CI and docs

- [ ] CI `verify`: nothing new beyond `pnpm db:env` also writing `MAILPIT_URL` (e2e needs it). README: sign-in flow, local Mailpit URL, production Auth settings checklist (Site URL, redirect URLs, template, SMTP, rate limit). `.env.example`: `MAILPIT_URL` (local only).
- [ ] Production checklist for the user before merge: hosted Auth Site URL + redirect URLs + template + SMTP (from Part A). Without SMTP, hosted Supabase only e-mails project team members — sign-in would work only for the user.
