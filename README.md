# MøtOpp

A shared portal for professional forums in Kristiansund (first out: KSU IT-Forum). Forums own their member lists, publish meetings and send invitations from their own domain.

- Design spec: [docs/superpowers/specs/2026-11-25-motopp-design.md](docs/superpowers/specs/2026-11-25-motopp-design.md)
- Roadmap (stepwise delivery): [docs/superpowers/plans/2026-11-28-motopp-veikart.md](docs/superpowers/plans/2026-11-28-motopp-veikart.md)

## Stack

SvelteKit 3 (Svelte 5, TypeScript) on Cloudflare Workers, Tailwind CSS v4 with theme tokens, Vitest, Playwright. Later steps add Supabase, Scaleway Transactional Email and Sentry.

## Code organisation: vertical slices

```
src/
  routes/     thin routing only; each route uses one slice
  features/   one folder per use case (UI, server logic, e-mail templates, tests)
  shared/     infrastructure without domain rules (theme, config, UI primitives)
  env.ts      environment variables (validated at build and startup)
```

- Import a slice through its entry point: `import { LandingPage } from '#features/landing'`.
- Import shared code with the file extension: `import { parseSiteUrl } from '#shared/config.ts'`.
- `pnpm lint` fails if a slice reaches into another slice's internals or if `shared/` imports a slice.

## Getting started

Requires Node 26 and pnpm 11.

```sh
pnpm install
cp .env.example .env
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

## Environment variables

| Name              | Where                                                     | Example             |
| ----------------- | --------------------------------------------------------- | ------------------- |
| `PUBLIC_SITE_URL` | `.env` locally; `vars` in `wrangler.jsonc` for the Worker | `https://motopp.no` |

## CI/CD

GitHub Actions (`.github/workflows/ci.yml`) runs lint, type check, unit and e2e tests on every pull request and push. Pushes to `main` deploy to Cloudflare Workers; pull requests from this repository get a preview version.

Required repository settings:

- Secrets: `CLOUDFLARE_API_TOKEN` (Workers edit permission), `CLOUDFLARE_ACCOUNT_ID`
- Optional variable: `PUBLIC_SITE_URL` (defaults to `https://motopp.no`)
- Environment: `production`
