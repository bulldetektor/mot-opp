# MøtOpp

A shared portal for professional forums in Kristiansund (first out: KSU IT-Forum). Forums own their member lists, publish meetings and send invitations from their own domain.

- Design spec: [docs/superpowers/specs/2026-11-25-motopp-design.md](docs/superpowers/specs/2026-11-25-motopp-design.md)
- Roadmap (stepwise delivery): [docs/superpowers/plans/2026-11-28-motopp-veikart.md](docs/superpowers/plans/2026-11-28-motopp-veikart.md)

## Stack

SvelteKit 3 (Svelte 5, TypeScript) on Cloudflare Workers, Tailwind CSS v4 with theme tokens, Supabase (Postgres, RLS) read server-side with the publishable key, Vitest, Playwright, pgTAP. Later steps add Scaleway Transactional Email and Sentry.

## Code organisation: vertical slices

```
src/
  routes/     thin routing only; each route uses one slice
  features/   one folder per use case (UI, server logic, e-mail templates, tests)
  shared/     infrastructure without domain rules (theme, config, UI primitives)
  env.ts      environment variables (validated at build and startup)
  hooks.server.ts  one Supabase client per request on locals.db
supabase/
  migrations/ schema changes (the only way to change the schema)
  tests/      pgTAP tests (RLS, grants, constraints)
  seed.sql    local test data only
```

- Import a slice through its entry points: components from `#features/portal`, server loaders from `#features/portal/server`.
- Import shared code with the file extension: `import { parseSiteUrl } from '#shared/config.ts'`.
- `pnpm lint` fails if a slice reaches into another slice's internals or if `shared/` imports a slice.

## Getting started

Requires Node 26, pnpm 11 and Docker (for the local Supabase stack).

```sh
pnpm install
cp .env.example .env
pnpm db:start   # local Supabase (experimental fast stack, port picked per project)
pnpm db:env     # writes SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY and MAILPIT_URL to .env
pnpm dev
```

## Commands

| Command                      | What it does                                            |
| ---------------------------- | ------------------------------------------------------- |
| `pnpm dev`                   | Dev server on :4173 (stop it before `pnpm test:e2e`)    |
| `pnpm build && pnpm preview` | Production build served by `wrangler dev` on :4173      |
| `pnpm lint`                  | Prettier check + ESLint (including slice boundaries)    |
| `pnpm check`                 | Type check (svelte-check)                               |
| `pnpm test`                  | Unit tests (Vitest)                                     |
| `pnpm test:dev-server`       | Starts the dev server and checks a redirect (slow)      |
| `pnpm test:e2e`              | End-to-end tests (Playwright, `*.e2e.ts`)               |
| `pnpm db:start` / `db:stop`  | Start / stop the local Supabase stack                   |
| `pnpm db:reset`              | Recreate the local DB from migrations + seed            |
| `pnpm db:test`               | pgTAP tests                                             |
| `pnpm db:env`                | Write local Supabase URL, key and Mailpit URL to `.env` |
| `pnpm db:types`              | Regenerate `src/shared/supabase/database.types.ts`      |

New migration: `pnpm supabase migration new <name>`, then `pnpm db:reset && pnpm db:test && pnpm db:types`.

The local stack is Supabase's experimental stack (`experimental.stack` in `supabase/config.jsonc`): each project, worktree or branch gets its own database and ports, so it runs next to other local Supabase projects. Its commands may change between CLI releases. Keep `supabase/supabase.lock` committed; in CI, `supabase start` fails if it is out of date.

## Environment variables

| Name                       | Where                                                                                   | Example                     |
| -------------------------- | --------------------------------------------------------------------------------------- | --------------------------- |
| `PUBLIC_SITE_URL`          | Build: `.env` locally, env in CI. Worker runtime: `--var` (preview script, deploy job)  | `https://motopp.no`         |
| `SUPABASE_URL`             | Server-only. `.env` locally (`pnpm db:env`); repo variable + `--var` in production      | `https://<ref>.supabase.co` |
| `SUPABASE_PUBLISHABLE_KEY` | Server-only. Publishable key (never the secret key); RLS applies                        | `sb_publishable_…`          |
| `MAILPIT_URL`              | Local only (`pnpm db:env`); e2e tests read sign-in e-mails from it. Never in production | `http://127.0.0.1:<port>`   |

None of these are hardcoded. Except `MAILPIT_URL`, each is required at build and when the Worker starts; a missing or invalid value fails the build and makes the Worker refuse requests.

## Sign-in

Magic-link sign-in with no passwords: `/log-in` asks for an e-mail address, Supabase Auth sends a link, `/auth/confirm` verifies it and starts a cookie session, and `/log-out` ends it. `/me` is the profile page. `?next=` returns the user to the page they came from (same-origin paths only). The e-mail template (magic link and signup confirmation) is `supabase/templates/magic-link.html`.

Locally, all auth e-mail lands in Mailpit instead of being sent. Its URL is `MAILPIT_URL` in `.env` (also shown by `pnpm supabase status`).

Joining a forum (`/[forum]` and `/[forum]/join?source=…`) uses the same sign-in e-mail, so a join takes one e-mail and one press. The form asks for e-mail, name, consent and a Turnstile check, then sends the sign-in e-mail with `next=/{slug}/join/confirm?source=…`. On `/auth/confirm` one press on «Bekreft» signs the person in and subscribes them (`follow_forum`); `/[forum]/join/confirmed` then shows their name (with «Endre» to `/me`) and «Andre forum». Signed-in people use «Følg» and «Slutt å følge» instead, and `/me` has a switch per active forum. Memberships are written only through the SQL functions `follow_forum` and `unfollow_forum`. `source` is `signup`, `cross-forum`, `me`, or a validated `?source=` value.

### Production Auth checklist

Set in the hosted Supabase dashboard (Authentication) before merging to `main`; none of it is deployed by CI.

- **E-mail templates:** BOTH "Confirm signup" and "Magic Link" in the dashboard (Authentication > Emails) must use `supabase/templates/magic-link.html` exactly, with subject `Bekreft e-postadressen din på MøtOpp` (heading and button «Bekreft»). The template changed in step 4: paste it again into both templates, including the subject, if they were set up before. With "Confirm email" on, a first-time sign-in sends Confirm signup, not Magic Link; the link (`type=email`) verifies for both. Locally `auth.email.enable_confirmations` is on and both templates are set in `supabase/config.jsonc` to match. Older templates that build the link from `RedirectTo` allow token injection and login CSRF; this one builds the link from Site URL and only copies `next`.
- **Site URL:** must equal the Worker's `PUBLIC_SITE_URL` exactly, without a trailing slash (e.g. `https://motopp.no`, or the workers.dev URL until the domain is live). If they differ, `next` silently falls back to `/me`; a trailing slash gives a `//auth/confirm` link.
- **Redirect URLs:** allow only the confirmation path, e.g. `https://motopp.no/auth/confirm**`. Never a host-wide wildcard.
- **Custom SMTP:** required. Without it hosted Supabase only e-mails project team members, so sign-in would work for the team only. Scaleway TEM: host `smtp.tem.scaleway.com`, port 587 (STARTTLS) or 465/2465 (TLS), user = Scaleway Project ID, password = API secret key of a dedicated key with Transactional Email permission only. Sender `MøtOpp <no-reply@post.motopp.no>`.
- **Rate limits (e-mail):** raise the auth e-mail limit to a sane value (e.g. 30 per hour) and keep the per-address minimum interval at 60 s. The local `auth.rate_limit.email_sent` (2 per hour in `supabase/config.jsonc`) is a dev value, not for production.
- **Rate limits (per IP):** raise the per-IP "sign-ups and sign-ins" and "token verifications" limits (default about 30 per 5 minutes), and consider "token refreshes" too. Every Auth call comes from the Worker, so all visitors share one IP and one bucket. When the token-verification limit is hit, the confirmation page asks the visitor to wait and press «Logg inn» (or «Bekreft» on a join link) again.

### Production Turnstile checklist

Both **before merging** to `main`:

- Repository variable `PUBLIC_TURNSTILE_SITE_KEY=0x4AAAAAAGhpounZmJYqE4DC` (passed to the Worker with `--var` at deploy).
- GitHub repository secret `TURNSTILE_SECRET_KEY`. CI uses it for the build (which validates every declared variable) and uploads it as the Worker secret of the same name together with each deploy (`wrangler deploy --secrets-file`), so there is no manual Worker-secret step. The deploy fails with a clear error if the secret is empty. It is never passed with `--var` and is not inlined in the build output.
- The widget's allowed hostnames include `motopp.no` (and any preview host if PR previews are turned on, since previews build with the production site key).

After the first deploy, check `/log-in` and the join form on motopp.no by hand with the real keys (the test keys cannot catch token-rotation problems).

Local and CI use Cloudflare's always-pass test keys from `.env.example`.

## Admin

`/admin/[forum]` is where organizers manage a forum's meetings: create and edit (rich text with Tiptap, cover image), publish and unpublish, delete, and register past meetings (`/admin/[forum]/events/new?past`) with «Faktisk oppmøte». Only people with role `organizer` or `owner` in `forum_memberships` get in; everyone else, and every inactive forum, gets 404. `/me` shows «Administrer» for the forums where the user is organizer or owner. Cover images live in the Storage bucket `event-covers`, created by the migration `20261211235450_admin_events.sql`.

There is no UI for roles. The first organizer of a forum is made with `supabase/snippets/make-organizer.sql`: the person joins the forum first, then you run the snippet in the Supabase SQL editor with their e-mail and the forum slug. If they have not joined, it changes nothing (0 rows returned).

Locally, the seed has organizers `arrangor@ksuitf.test` (ksuitf), `arrangor@testforum.test` (testforum) and `arrangor@e2e-admin.test` (`e2e-admin`, «E2E-forum»). The admin e2e tests create and publish meetings only in `e2e-admin`, so the exact lists the other e2e tests check on ksuitf stay intact. `pnpm db:start` now also starts Storage. The e2e `setup` project signs all three in once per run and keeps the session in git-ignored `playwright/.auth/`; each address gets one sign-in e-mail per 60 s, so do not start e2e runs back-to-back.

### Production admin checklist

- Run the migration: CI does it on push to `main` (`supabase db push`), and it creates the `event-covers` bucket. Check that the bucket exists in the dashboard (Storage).
- Make the first organizer: have them join the forum, then run `supabase/snippets/make-organizer.sql` in the SQL editor.

## CI/CD

GitHub Actions (`.github/workflows/ci.yml`) runs lint, pgTAP, type check, unit and e2e tests (against a local Supabase stack) on every pull request and push. Pushes to `main` apply new migrations to the hosted database (`supabase db push`) and then deploy to Cloudflare Workers; pull requests from this repository get a preview version.

Required repository settings:

- Secrets: `CLOUDFLARE_API_TOKEN` (Workers edit permission), `CLOUDFLARE_ACCOUNT_ID`, `SUPABASE_ACCESS_TOKEN` (scoped token for this project only, with the permissions `supabase db push --help` lists: database write, database pooling config read, projects read), `SUPABASE_DB_PASSWORD`
- Variables `SUPABASE_PROJECT_REF`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` (required for deploy)
- Secret `TURNSTILE_SECRET_KEY` and variable `PUBLIC_TURNSTILE_SITE_KEY` (required for deploy; see the Turnstile checklist)
- Variable `PUBLIC_SITE_URL` (required for deploy, e.g. `https://motopp.no`)
- Variable `PREVIEW_SITE_URL` (optional; enables preview versions for pull requests)
- Environment: `production`
