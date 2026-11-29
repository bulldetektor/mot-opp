# Step 1: Forums from the database — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `/` lists active forums from Supabase and `/[forum]` shows a forum page; KSU IT-Forum exists in production via a data migration.

**Architecture:** Supabase (Postgres + PostgREST) is read server-side from the Worker with the publishable key, so RLS and column grants are the enforcement layer. `src/hooks.server.ts` creates one stateless client per request on `event.locals.db`. Two slices: `portal` (owns `/`, replaces `landing`) and `view-forum` (owns `/[forum]`). Each slice gets a client-safe entry (`index.ts`) and a server entry (`index.server.ts`).

**Tech Stack:** Supabase CLI 3.x (npm devDependency `supabase`), `@supabase/supabase-js` 2.x, pgTAP via `supabase test db`, plus the step 0 stack (SvelteKit 3.4, Cloudflare Workers, Vitest, Playwright, eslint-plugin-boundaries).

**Spec:** [../specs/2026-11-25-motopp-design.md](../specs/2026-11-25-motopp-design.md) §4 `forums`, §6 public pages, §13, §15. Roadmap: [2026-11-28-motopp-veikart.md](2026-11-28-motopp-veikart.md) step 1.

## Global Constraints

- Branch `step-1-forums`. Commits as `Kjetil Klaussen <kjetil.klaussen@gmail.com>`; verify with `git log --format='%ae %ce' main..`. Push as bulldetektor; `gh` via `GH_TOKEN=$(gh auth token --user bulldetektor) gh …`.
- All code, comments, tests, commit messages in English. UI copy in Norwegian bokmål.
- Vertical slices: routes import one slice (+ `#shared`); `#shared` imports include the extension; slices never import other slices' internals.
- Every migration that creates a table: RLS enabled, explicit grants to `anon`/`authenticated`/`service_role` (projects no longer get default Data API grants), pgTAP tests. Schema changes only via `supabase/migrations`.
- Service role / secret key never used in step 1; it never reaches client code.
- Nothing hardcoded per environment: `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` come from env (`.env` locally, `--var` on the Worker, repo variables in CI).
- `forums` columns exactly as spec §4: `id`, `slug` (unique), `name`, `description`, `logo_path`, `theme` (`kystlys` | `terminal`), `accent_color` (nullable hex), `sender_name`, `reply_to`, `is_active`, `created_at`.
- Pin the Supabase CLI to `^3` (v4 removes `--project-ref`/`--linked`).
- Prereq locally: Docker Desktop running.

## Review Focus

1. **Forum slugs that collide with app routes** (`meg`, `admin`, `personvern`, `api`, …) → rejected by a DB check constraint, so `/[forum]` never shadows a fixed page → pgTAP (Task 1).
2. **Organizer contact data leaking publicly:** `reply_to`/`sender_name` must not be readable by `anon` → column-grant pgTAP test (Task 1).
3. **Mixed-case URL** (`/KSUITF`) → 308 redirect to `/ksuitf`, not 404 → e2e (Task 5).
4. **Inactive forum URL** → 404 with Norwegian page, same as unknown slug (does not reveal it exists) → e2e (Task 5).
5. **Database unreachable or erroring** → Norwegian «Noe gikk galt» page, never an empty list that looks like "no forums" and never raw Supabase errors → unit test on the slice loader with a failing client (Task 4).

---

## File structure

| File                                                                               | Responsibility                                                                                                                            |
| ---------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `supabase/config.jsonc`, `supabase/.gitignore`                                     | From `supabase init` (CLI 3.4 creates `config.jsonc`)                                                                                     |
| `supabase/migrations/<ts>_create_forums.sql`                                       | Table, constraints, RLS, grants                                                                                                           |
| `supabase/migrations/<ts>_seed_ksuitf_forum.sql`                                   | Production data: KSU IT-Forum (idempotent)                                                                                                |
| `supabase/seed.sql`                                                                | Local-only test data                                                                                                                      |
| `supabase/tests/forums.test.sql`                                                   | pgTAP: RLS, grants, constraints                                                                                                           |
| `scripts/write-local-env.mjs`                                                      | Writes Supabase values from `supabase status -o json` into `.env`                                                                         |
| `src/env.ts`                                                                       | + `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` (private, runtime)                                                                           |
| `src/shared/config.ts`                                                             | `parseOrigin` (generalised from `parseSiteUrl`)                                                                                           |
| `src/shared/supabase/client.ts`                                                    | `createDbClient`                                                                                                                          |
| `src/shared/supabase/database.types.ts`                                            | Generated by `supabase gen types`                                                                                                         |
| `src/hooks.server.ts`, `src/app.d.ts`                                              | `event.locals.db`                                                                                                                         |
| `src/features/portal/`                                                             | `PortalPage.svelte`, `ForumCard.svelte`, `load-portal.server.ts`, tests, `index.ts`, `index.server.ts` (replaces `src/features/landing/`) |
| `src/features/view-forum/`                                                         | `ForumPage.svelte`, `load-forum.server.ts`, tests, `index.ts`, `index.server.ts`                                                          |
| `src/routes/+page.server.ts`, `src/routes/[forum]/+page.server.ts`, `+page.svelte` | Thin routes                                                                                                                               |
| `package.json` (`imports`), `eslint.config.js`                                     | Server entry alias + boundary rule                                                                                                        |
| `.github/workflows/ci.yml`, `README.md`, `.env.example`                            | CI with local Supabase; deploy pushes migrations                                                                                          |

---

### Task 1: Supabase locally, `forums` table, pgTAP

**Files:** Create `supabase/**` (above), `scripts/write-local-env.mjs`; Modify `package.json`, `.env.example`, `.gitignore`.

**Interfaces:**

- Produces: table `public.forums`; scripts `db:start` (`supabase start -x studio,imgproxy,logflare,vector,supavisor,edge-runtime`), `db:stop`, `db:reset` (`supabase db reset`), `db:test` (`supabase test db`), `db:env` (`node scripts/write-local-env.mjs`), `db:types` (`supabase gen types typescript --local > src/shared/supabase/database.types.ts`).
- Local seed data (consumed by Tasks 4–5 e2e): migration inserts `ksuitf` «KSU IT-Forum» (active); `seed.sql` adds `testforum` «Testforum» (active) and `arkivert` «Arkivert forum» (`is_active = false`).

- [ ] **Step 1:** `git switch -c step-1-forums`; `pnpm add -D supabase@^3 && pnpm add @supabase/supabase-js@^2`; `pnpm supabase init` (accept defaults, no IDE settings). Add `supabase/.temp/` etc. per generated `supabase/.gitignore`. Add the `db:*` scripts.
- [ ] **Step 2: Write pgTAP tests first** in `supabase/tests/forums.test.sql` (`begin; create extension if not exists pgtap with schema extensions; select plan(N); … select * from finish(); rollback;`). Insert fixtures as the table owner before switching role. Assertions:
  - `has_table('public','forums')`; `col_is_unique('public','forums','slug')`.
  - `set local role anon;` `results_eq('select slug from public.forums order by slug', array['ksuitf','testforum',<fixtures active>])` — inactive rows invisible.
  - `throws_ok('select reply_to from public.forums', '42501')` and same for `sender_name` as `anon`.
  - `throws_ok($$insert into public.forums (slug,name,sender_name) values ('x','x','x')$$, '42501')` as `anon`; same for `update` and `delete`.
  - `reset role;` then constraint checks with `throws_ok(..., '23514')` for slugs `'Admin'`, `'meg'`, `'admin'`, `'personvern'`, `'api'`, `'bad slug'`, `'-start'`, `'slutt-'`, `'a--b'`; accent `'blue'` and `'#12345'`; theme `'dark'`. `lives_ok` for slug `'ocean-network'`, accent `'#0B5FA5'`, accent `null`.
  - `results_eq('select name from public.forums where slug = ''ksuitf''', array['KSU IT-Forum'])`.
- [ ] **Step 3:** `pnpm db:start && pnpm db:test` → FAIL (table missing).
- [ ] **Step 4: Migration `create_forums`** (`pnpm supabase migration new create_forums`):
  - Columns per Global Constraints; `id uuid primary key default gen_random_uuid()`, `name text not null`, `description text not null default ''`, `sender_name text not null`, `reply_to text` (nullable until admin exists), `theme text not null default 'kystlys' check (theme in ('kystlys','terminal'))`, `accent_color text check (accent_color ~ '^#[0-9A-Fa-f]{6}$')`, `is_active boolean not null default true`, `created_at timestamptz not null default now()`.
  - `slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and slug not in ('admin','api','auth','bli-med','logg-inn','logg-ut','meg','personvern','_app'))`.
  - `alter table public.forums enable row level security;` policy `"Active forums are public"` `for select to anon, authenticated using (is_active)`.
  - `revoke all on public.forums from anon, authenticated;` first — makes the result independent of the project's "Grant API access to new tables automatically" setting and of the local stack's defaults.
  - `grant select (id, slug, name, description, logo_path, theme, accent_color, is_active, created_at) on public.forums to anon, authenticated;` `grant select, insert, update, delete on public.forums to service_role;`
- [ ] **Step 5: Migration `seed_ksuitf_forum`:** `insert into public.forums (slug, name, description, sender_name) values ('ksuitf', 'KSU IT-Forum', '<description>', 'KSU IT-Forum') on conflict (slug) do nothing;` Description (exact copy): «Faglig forum for IT-folk i Kristiansund og omegn. Vi møtes jevnlig til foredrag, erfaringsdeling og en prat over en matbit.» `seed.sql` inserts `testforum`/`arkivert` with `on conflict do nothing`.
- [ ] **Step 6:** `pnpm db:reset && pnpm db:test` → PASS. Break-check: temporarily change the policy to `using (true)`, confirm the inactive-row test fails, revert.
- [ ] **Step 7: `scripts/write-local-env.mjs`:** runs `pnpm supabase status -o json`, maps `API_URL` → `SUPABASE_URL`, `PUBLISHABLE_KEY` → `SUPABASE_PUBLISHABLE_KEY` (confirm field names from the actual JSON; fail with a clear message if missing), and upserts those two lines in `.env` (creating it from `.env.example` if absent), leaving other lines untouched. `.env.example` gets both keys with placeholder values and a comment `# pnpm db:env fills these from the local Supabase stack`.
- [ ] **Step 8:** `pnpm db:types` (creates the types file; Task 3 consumes it). Commit: `feat(db): forums table with RLS, column grants and pgTAP tests`

### Task 2: Server entry points for slices

**Files:** Modify `package.json` (`imports`), `eslint.config.js`, `src/shared/architecture.test.ts`.

**Interfaces:**

- Produces: `#features/<slice>/server` → `./src/features/<slice>/index.server.js`. Routes' `+page.server.ts` import loaders from `#features/<slice>/server`; `+page.svelte` imports components from `#features/<slice>`. Boundary rule allows `fileInternalPath` `index.ts` **or** `index.server.ts`.

- [ ] **Step 1: Tests** (extend `architecture.test.ts`; create a throwaway `src/features/landing/index.server.ts` exporting a constant only if needed for resolution, and delete it in Task 4): allowed — `src/routes/fixture/+page.server.ts` importing `#features/landing/server`; forbidden — `src/features/other/fixture.ts` importing `../landing/load.server.ts` (any non-entry file).
- [ ] **Step 2:** `pnpm test src/shared/architecture.test.ts` → FAIL.
- [ ] **Step 3:** Add `"#features/*/server": "./src/features/*/index.server.js"` to `imports` (Node picks the longer key over `#features/*`; confirm with `pnpm check`). Update both `fileInternalPath` selectors to accept `['index.ts', 'index.server.ts']` (check the v7 selector supports arrays/globs; otherwise add a second allow entry).
- [ ] **Step 4:** `pnpm test && pnpm lint && pnpm check` → PASS. Commit: `chore: server entry points for slices`

### Task 3: Supabase client per request

**Files:** Create `src/shared/supabase/client.ts`, `src/hooks.server.ts`; Modify `src/env.ts`, `src/shared/config.ts`, `src/shared/config.test.ts`, `src/app.d.ts`.

**Interfaces:**

- Consumes: `Database` type from `#shared/supabase/database.types.ts` (Task 1).
- Produces:
  - `parseOrigin(name: string, raw: string | undefined): string` — `parseSiteUrl(raw)` becomes `parseOrigin('PUBLIC_SITE_URL', raw)`; messages name the variable.
  - `type Db = SupabaseClient<Database>`; `createDbClient(url: string, key: string): Db` with `auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }`.
  - `App.Locals { db: Db }`; `hooks.server.ts` `handle` sets `event.locals.db = createDbClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY)` reading from `$app/env/private`.
  - `src/env.ts`: `SUPABASE_URL` (private, runtime, `schema: (v) => parseOrigin('SUPABASE_URL', v)`), `SUPABASE_PUBLISHABLE_KEY` (private, runtime, schema rejects empty with a message naming the variable).

- [ ] **Step 1: Tests** in `config.test.ts`: `parseOrigin('SUPABASE_URL', 'http://127.0.0.1:54321')` → `'http://127.0.0.1:54321'`; `parseOrigin('SUPABASE_URL', undefined)` throws `/SUPABASE_URL/`; existing `parseSiteUrl` tests unchanged. Add `src/shared/supabase/client.test.ts`: `createDbClient('http://127.0.0.1:54321', 'sb_publishable_test')` returns an object with `from` function (smoke; no network).
- [ ] **Step 2:** `pnpm test` → FAIL.
- [ ] **Step 3:** Implement. Preview script also needs the two vars at Worker runtime: wrangler dev reads `.env`, so no `--var` needed locally; document it.
- [ ] **Step 4:** `pnpm test && pnpm check && pnpm lint` → PASS; `pnpm build` with `.env` from `pnpm db:env`. Commit: `feat(shared): per-request Supabase client on locals.db`

### Task 4: `portal` slice owns `/`

**Files:** Move `src/features/landing/` → `src/features/portal/` (rename `LandingPage.svelte` → `PortalPage.svelte`, `landing.e2e.ts` → `portal.e2e.ts`); Create `ForumCard.svelte`, `load-portal.server.ts`, `load-portal.server.test.ts`, `index.server.ts`, `src/routes/+page.server.ts`; Modify `src/routes/+page.svelte`, `index.ts`.

**Interfaces:**

- Consumes: `Db`, `locals.db`.
- Produces: `type ForumSummary = { slug: string; name: string; description: string }`; `loadPortal(db: Db): Promise<{ forums: ForumSummary[] }>` — active forums ordered by `name` (RLS already filters inactive; still select explicit columns only); throws `Error('Could not load forums')` (with `cause`) on a Supabase error, never returns `[]` for an error. `PortalPage` props `{ forums: ForumSummary[] }`.

- [ ] **Step 1: Tests.**
  - Unit (`load-portal.server.test.ts`) with a minimal stub `db` whose `from().select().order()` resolves `{ data: null, error: { message: 'boom' } }` → `await expect(loadPortal(db)).rejects.toThrow('Could not load forums')`; and with `{ data: [...], error: null }` → returns `{ forums: [...] }` unchanged.
  - e2e (`portal.e2e.ts`, needs local Supabase + `pnpm db:env`): keep title/lang/h1/mobile tests; replace the Meetup card test with: forum cards in order «KSU IT-Forum», «Testforum»; «Arkivert forum» not present; card «KSU IT-Forum» links to `/ksuitf` and shows the description text.
- [ ] **Step 2:** `pnpm test` and `pnpm test:e2e` → FAIL.
- [ ] **Step 3:** Implement. Route: `export const load = ({ locals }) => loadPortal(locals.db);`. Page copy: h1 «MøtOpp», ingress «Felles møteplass for faglige forum i Kristiansund.», h2 «Forum», cards (`rounded-card border-line bg-surface`, name in `font-title`, description clamped to 3 lines). Empty state (no forums): «Ingen forum er publisert ennå.»
- [ ] **Step 4:** All green (`pnpm test`, `pnpm test:e2e`, `pnpm lint`, `pnpm check`); screenshot 375/1280. Delete any throwaway file from Task 2. Commit: `feat(portal): list forums from the database on the front page`

### Task 5: `view-forum` slice owns `/[forum]`

**Files:** Create `src/features/view-forum/*`, `src/routes/[forum]/+page.server.ts`, `src/routes/[forum]/+page.svelte`.

**Interfaces:**

- Consumes: `Db`, `locals.db`.
- Produces: `type ForumDetails = { slug: string; name: string; description: string }`; `loadForum(db: Db, slug: string): Promise<ForumDetails | null>` (`.eq('slug', slug).maybeSingle()`; throws `Error('Could not load forum')` on Supabase error). Route `load`: if `params.forum !== params.forum.toLowerCase()` → `redirect(308, resolve('/[forum]', { forum: params.forum.toLowerCase() }))`; `null` → `error(404)`; else `{ forum }`. `ForumPage` props `{ forum: ForumDetails }`.

- [ ] **Step 1: Tests.**
  - Unit: `loadForum` returns `null` for `{ data: null, error: null }`; throws on error (stub as in Task 4).
  - e2e (`view-forum.e2e.ts`): `/ksuitf` → title «KSU IT-Forum · MøtOpp», h1 «KSU IT-Forum», description visible, link «Alle forum» → `/`; `/arkivert` → 404 + «Fant ikke siden»; `/finnes-ikke` → 404 + «Fant ikke siden»; `/KSUITF` → final URL `/ksuitf` (and response chain contains 308); no horizontal scroll at 375 px on `/ksuitf`.
- [ ] **Step 2:** → FAIL.
- [ ] **Step 3:** Implement. Description rendered as plain text with `whitespace-pre-line` (no HTML). Remove step 0's `src/features/landing` remnants if any.
- [ ] **Step 4:** All green + screenshot. Commit: `feat(view-forum): forum page at /[forum]`

### Task 6: CI with local Supabase; deploy runs migrations

**Files:** Modify `.github/workflows/ci.yml`, `README.md`, `.env.example`, `playwright.config.ts` (if needed).

- [ ] **Step 1: `verify` job:** after install: `pnpm db:start`, `pnpm db:test`, `pnpm db:env`, then types drift check `pnpm db:types && git diff --exit-code src/shared/supabase/database.types.ts`, then existing lint/check/test/e2e. Raise Playwright `webServer.timeout` to 180 s (build inside webServer).
- [ ] **Step 2: `deploy` job:** require repo variables `SUPABASE_PROJECT_REF`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` (same pattern as the `PUBLIC_SITE_URL` guard). Before `wrangler deploy`: apply migrations to the hosted project with the CLI 3 commands — check `pnpm supabase link --help` and `pnpm supabase db push --help` for the exact non-interactive form (expected: `supabase link --project-ref "$SUPABASE_PROJECT_REF"` then `supabase db push --yes --remote`), with step-level env `SUPABASE_ACCESS_TOKEN` and `SUPABASE_DB_PASSWORD` (secrets). Then `wrangler deploy --var PUBLIC_SITE_URL:… --var SUPABASE_URL:… --var SUPABASE_PUBLISHABLE_KEY:…`. Build step env also gets the two Supabase vars (build validates env).
- [ ] **Step 3: `preview` job:** add the same Supabase `--var`s (reads production data read-only via RLS; acceptable for public data) — or skip if `PREVIEW_SITE_URL` unset (unchanged).
- [ ] **Step 4:** README: Docker prerequisite, `pnpm db:start && pnpm db:env`, `db:*` scripts, new env vars, new repo secrets/variables. Local full run: `pnpm db:reset && pnpm db:test && pnpm lint && pnpm check && pnpm test && pnpm test:e2e`.
- [ ] **Step 5:** Commit `ci: run Supabase locally in CI and push migrations on deploy`; push branch; open PR; CI green.
- [ ] **Step 6 (user):** Supabase project (EU, Free, private account; Data API on, "Grant API access to new tables automatically" off, "Enable RLS on new tables automatically" on); repo secrets `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD`; variables `SUPABASE_PROJECT_REF`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`. Merge → verify `https://motopp.bulldetektor.workers.dev/` lists KSU IT-Forum and `/ksuitf` works.
