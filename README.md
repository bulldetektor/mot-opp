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
pnpm db:env     # writes SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY to .env
pnpm dev
```

## Commands

| Command                      | What it does                                         |
| ---------------------------- | ---------------------------------------------------- |
| `pnpm dev`                   | Dev server                                           |
| `pnpm build && pnpm preview` | Production build served by `wrangler dev` on :4173   |
| `pnpm lint`                  | Prettier check + ESLint (including slice boundaries) |
| `pnpm check`                 | Type check (svelte-check)                            |
| `pnpm test`                  | Unit tests (Vitest)                                  |
| `pnpm test:e2e`              | End-to-end tests (Playwright, `*.e2e.ts`)            |
| `pnpm db:start` / `db:stop`  | Start / stop the local Supabase stack                |
| `pnpm db:reset`              | Recreate the local DB from migrations + seed         |
| `pnpm db:test`               | pgTAP tests                                          |
| `pnpm db:env`                | Write local Supabase URL and key to `.env`           |
| `pnpm db:types`              | Regenerate `src/shared/supabase/database.types.ts`   |

New migration: `pnpm supabase migration new <name>`, then `pnpm db:reset && pnpm db:test && pnpm db:types`.

The local stack is Supabase's experimental stack (`experimental.stack` in `supabase/config.jsonc`): each project, worktree or branch gets its own database and ports, so it runs next to other local Supabase projects. Its commands may change between CLI releases. Keep `supabase/supabase.lock` committed; in CI, `supabase start` fails if it is out of date.

## Environment variables

| Name                       | Where                                                                                  | Example                     |
| -------------------------- | -------------------------------------------------------------------------------------- | --------------------------- |
| `PUBLIC_SITE_URL`          | Build: `.env` locally, env in CI. Worker runtime: `--var` (preview script, deploy job) | `https://motopp.no`         |
| `SUPABASE_URL`             | Server-only. `.env` locally (`pnpm db:env`); repo variable + `--var` in production     | `https://<ref>.supabase.co` |
| `SUPABASE_PUBLISHABLE_KEY` | Server-only. Publishable key (never the secret key); RLS applies                       | `sb_publishable_…`          |

None of these are hardcoded. Each is required at build and when the Worker starts; a missing or invalid value fails the build and makes the Worker refuse requests.

## CI/CD

GitHub Actions (`.github/workflows/ci.yml`) runs lint, pgTAP, type check, unit and e2e tests (against a local Supabase stack) on every pull request and push. Pushes to `main` apply new migrations to the hosted database (`supabase db push`) and then deploy to Cloudflare Workers; pull requests from this repository get a preview version.

Required repository settings:

- Secrets: `CLOUDFLARE_API_TOKEN` (Workers edit permission), `CLOUDFLARE_ACCOUNT_ID`, `SUPABASE_ACCESS_TOKEN` (scoped token for this project only, with the permissions `supabase db push --help` lists: database write, database pooling config read, projects read), `SUPABASE_DB_PASSWORD`
- Variables `SUPABASE_PROJECT_REF`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` (required for deploy)
- Variable `PUBLIC_SITE_URL` (required for deploy, e.g. `https://motopp.no`)
- Variable `PREVIEW_SITE_URL` (optional; enables preview versions for pull requests)
- Environment: `production`
