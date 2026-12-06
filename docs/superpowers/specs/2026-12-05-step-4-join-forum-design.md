# Step 4 — Join a forum: design

- **Date:** 2026-12-05
- **Roadmap:** step 4, «Bli med i forum» ([2026-11-28-motopp-veikart.md](../plans/2026-11-28-motopp-veikart.md))
- **Spec:** [2026-11-25-motopp-design.md](2026-11-25-motopp-design.md) §4 `forum_memberships`, §6 «Påmelding til forum», «Én bruker, mange forum», `/me`, §13
- **Builds on:** step 3 (magic-link sign-in, `profiles`, `/me`), decision record [0001](../../decisions/0001-email-provider.md)

## Intent

MøtOpp replaces Meetup for forums like KSU IT-Forum. Before a forum can invite people (step 7), it needs members
who have said yes to its e-mail. Step 4 lets people join a forum with double opt-in, lets signed-in people follow
more forums with one click, and lets everyone stop following from `/me`. Consent is always per forum.

## Goals

- **Join form** on `/[forum]` and the shareable `/[forum]/join?source=…` for people who are not signed in: e-mail,
  name, consent checkbox, Turnstile.
- **One e-mail** that both confirms the membership and signs the person in (spec §6). Pressing the button on the
  confirmation page makes the membership `subscribed` and records `consent_at` and `source`.
- **Same on-screen answer** whether the address is known or not.
- **Signed in:** «Følg {forum}» on `/[forum]` and `/[forum]/join` subscribes with one click, no e-mail. When
  following: «Du følger {forum}» with «Slutt å følge».
- **After confirming:** «Andre forum på MøtOpp» with checkboxes to follow more at once.
- **`/me`:** every active forum with a switch «Følger / Følger ikke».
- **Turnstile** on the join form and on `/log-in`.

## Non-goals (this step)

- **No forum e-mail of our own.** The confirmation goes out as a Supabase Auth e-mail. So no `EmailSender`, no
  `email_log`, no `List-Unsubscribe`.
- **No signed links (`shared/tokens`) and no unsubscribe link in e-mail.** They arrive with the first forum e-mail,
  invitations (step 7). The roadmap is updated to say so.
- **No `pending` memberships.** The value stays in the status check for CSV import (step 12).
- **No organizer views** of members (step 12), no roles beyond `member`.
- **No own per-IP rate limiting.** Turnstile plus Supabase Auth's limits (60 s per address, per-IP limits on the
  shared Worker IP) cover it for now.

## Anti-goals

- Revealing whether an address is a member or has a profile, through text, timing differences we add, or status.
- Joining someone to a forum without a deliberate press by the owner of the address (mail scanners follow links).
- Consent leaking between forums: following one forum never subscribes to another.
- A name or other personal data in a URL (links end up in logs and mail scanners).

## Constraints

- All URLs English; UI copy Norwegian bokmål. Vertical slices under `src/features/`; routes thin, but routes may
  compose several slices.
- Links never mutate on GET (spec §5): GET shows a page, the action runs on POST.
- The sign-in e-mail template (`supabase/templates/magic-link.html`) always links to
  `{{ .SiteURL }}/auth/confirm?token_hash=…&type=email&next=…`; only `next` comes from the request, and the app
  checks it with `safeNextPath`. Step 4 keeps that link shape.
- The template cannot know the forum's name: `.Data` is the user's stored metadata, which for a known user is not
  what this request sent. E-mail copy is therefore generic; the confirmation page names the forum.
- Supabase Auth ignores `options.data` for an existing user (sign-in, not sign-up), which is what we want: known
  people keep their name.
- `/[forum]/join` must win over `/[forum]/[event]`: SvelteKit ranks the static segment first, and `join` is already
  a reserved event slug.

## Approaches

|                | Approach                                                                                                                                                                | Trade-off                                                                                                                                                                                  |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **A (chosen)** | **Reuse sign-in.** The join form calls Supabase `signInWithOtp` with `next` pointing to the forum's join confirmation. Confirming signs in and subscribes in one press. | No `pending` rows, no tokens, no sender of our own; "one e-mail that confirms and signs in" comes for free. E-mail wording lives in Supabase's template and Supabase owns the send limits. |
| B              | **MøtOpp sends it.** `EmailSender` over Scaleway's API, signed token, `pending` membership.                                                                             | Groundwork for steps 7 and 12, but needs an unconfirmed auth user created up front plus a separate sign-in link. Much more work for the same visible result.                               |

The user chose A.

## Design

### Data: `forum_memberships`

As spec §4: `forum_id`, `profile_id`, `role` (`member` | `organizer` | `owner`, default `member`), `status`
(`pending` | `subscribed` | `unsubscribed`), `status_reason` (nullable: `user` | `hard_bounce` | `complaint`),
`consent_at`, `source`, `created_at`, plus `updated_at` (my call: needed later for "member since/left" stats).
PK (`forum_id`, `profile_id`); both FKs `on delete cascade`.

- **RLS:** `authenticated` selects only own rows. No direct insert/update/delete grants for clients.
- **Writes go through two `security definer` functions** (my call), so a client can never set `role`,
  `consent_at` or another person's row:
  - `follow_forum(forum_slug text, source text)`: active forum only; inserts or flips to `subscribed`, sets
    `consent_at = now()`, `source`, clears `status_reason`. Role is never changed on an existing row.
    Following an already-subscribed forum is a no-op (keeps the original `consent_at` and `source`).
  - `unfollow_forum(forum_slug text)`: sets `unsubscribed`, `status_reason = 'user'`.
  - Both use `auth.uid()`; `anon` gets no execute.
- **`source`:** from `?source=`, lowercased, `[a-z0-9-]{1,32}`, otherwise `signup` (my call). Forum-page form uses
  `signup`; the «Andre forum» checkboxes use `cross-forum`; `/me` switches use `me`.
- **Name for new people:** the join form passes `name` in `options.data`. `handle_confirmed_user` copies
  `raw_user_meta_data->>'name'` (trimmed, cut to 100) into `profiles.name` on profile creation. Existing profiles
  are untouched.
- pgTAP: own rows only; anon sees nothing; functions refuse inactive/unknown forums; role and other users' rows
  unreachable; re-follow after unfollow sets a new `consent_at`.

### Flow: not signed in

```text
/ksuitf  or  /ksuitf/join?source=qr
  form: e-post, navn, [x] samtykke, Turnstile       (POST ?/join)
    verify Turnstile (server, siteverify)
    signInWithOtp(email, data: {name}, emailRedirectTo: /auth/confirm?next=/ksuitf/join/confirm?source=qr)
    → «Sjekk e-posten din» (same answer for known and unknown; rate_limited → «Vent litt …»)
e-mail «Bekreft e-postadressen din på MøtOpp» → link to /auth/confirm?token_hash=…&next=/ksuitf/join/confirm?source=qr
/auth/confirm (GET): page says «Bekreft medlemskap i KSU IT-Forum», button «Bekreft»
/auth/confirm (POST): verifyOtp → signed in → follow_forum('ksuitf','qr') → 303 /ksuitf/join/confirmed
/ksuitf/join/confirmed: «Du er med i KSU IT-Forum» + «Andre forum på MøtOpp» (checkboxes, POST follows each)
```

- **One press** (my call): `/auth/confirm` recognises a `next` of the form `/{slug}/join/confirm[?source=…]`. Its
  load shows the forum's name and button text; its action runs `follow_forum` right after a successful
  `verifyOtp`, then redirects to `/{slug}/join/confirmed`. The route composes the `sign-in` and `join-forum`
  slices; neither slice imports the other. Any other `next` behaves exactly as in step 3.
- If the forum is unknown or inactive by the time of confirming: sign in anyway, go to `/me` (no error page).
- Consent checkbox is required on the form; its text names the forum: «Ja, jeg vil få e-post om møter i
  {forum}.» Consent time is the confirmation press.
- E-mail template copy changes so it reads right for both sign-in and joining (subject and heading
  «Bekreft e-postadressen din på MøtOpp», button «Bekreft»). One template stays, used for both Magic Link and
  Confirm signup. The hosted template must be updated by hand (README checklist).

### Flow: signed in

- `/[forum]` and `/[forum]/join` show «Følg {forum}» (POST `?/follow`, source from the URL or `signup`) instead of
  the form. When following: «Du følger {forum}» and a «Slutt å følge» button (POST `?/unfollow`).
- `/[forum]/join/confirm` (direct GET, e.g. old link while signed in) redirects to `/[forum]/join`.

### `/me`

A section «Forum» under the profile form: every active forum, name + switch-button «Følger» / «Følger ikke»
(one form per forum, POST, works without JS). Order: name.

### Turnstile

- Widget on the join form and `/log-in`, mode Managed. Site key in a public env var
  `PUBLIC_TURNSTILE_SITE_KEY` (production value `0x4AAAAAAGhpounZmJYqE4DC`), secret in `TURNSTILE_SECRET_KEY`
  (GitHub secret + `--var`/Worker secret; never in the repo).
- Server verifies every submit with Cloudflare's siteverify (token + `CF-Connecting-IP`) before calling Auth.
  Failure → «Vi klarte ikke å bekrefte at du er et menneske. Prøv igjen.» and no e-mail.
- Local, CI and e2e use Cloudflare's published always-pass test keys.
- The script loads only on pages with the form.

### Slices

```text
src/features/
├── join-forum/          # form on /[forum] and /[forum]/join, request + confirm, «Andre forum»
├── follow-forum/        # follow/unfollow for signed-in users, /me forum switches
src/shared/
└── turnstile/           # widget component + server verify
```

Slice split is a suggestion; the plan settles it.

### Tests

- Unit: `source` parsing, join-confirm `next` recognition, Turnstile verify (mocked fetch), request outcomes.
- pgTAP: as listed above.
- E2E (local Supabase + Mailpit, Turnstile test keys):
  - new person: join via `/ksuitf/join?source=qr` → e-mail → GET leaves them signed out and not a member → POST
    → signed in, `subscribed`, profile name from the form, «Andre forum» shown.
  - known person: same form → name unchanged, subscribed.
  - same on-screen answer for known and unknown address.
  - signed in: «Følg» → «Du følger»; «Slutt å følge» → back to «Følg».
  - `/me`: switch off and on reflects on the forum page.
  - `/log-in` still works with Turnstile.

## Left to the builder

- Exact Norwegian copy beyond the strings above, layout, and the switch's look (follow existing pages).
- Whether «Andre forum» is hidden when there are no other active forums (it should be).
- Slice names and file split; whether `follow-forum` and `join-forum` merge.
- Migration naming, pgTAP structure, e2e helpers.
