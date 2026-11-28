# Steg 0: skjelett + landingsside — implementasjonsplan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Kjørbar SvelteKit-app med Kystlys-tema og en statisk landingsside, med slice-grenser håndhevet av ESLint, testet i CI og deployet til Cloudflare Workers.

**Architecture:** Vertical slice: `src/features/landing/` eier landingssiden, `src/shared/` har tema, config og layout-skall, `src/routes/` er tynne. Ingen database eller e-post i dette steget.

**Tech Stack:** SvelteKit 2 / Svelte 5 / TypeScript, `@sveltejs/adapter-cloudflare` (target workers), Tailwind CSS v4, Vitest, Playwright, ESLint 10 + `eslint-plugin-boundaries`, pnpm 11, Node 26, wrangler 4.

**Spec:** [../specs/2026-11-25-motopp-design.md](../specs/2026-11-25-motopp-design.md) (§3, §9, §15) og [2026-11-28-motopp-veikart.md](2026-11-28-motopp-veikart.md).

## Global Constraints

- Git: commits som `Kjetil Klaussen <kjetil.klaussen@gmail.com>` (lokal config er satt). Sjekk med `git log -1 --format='%ae %ce'`. Aldri `@kontali`.
- Arbeid på gren `step-0-skeleton`, ikke direkte på `main`.
- All kode på engelsk: identifikatorer, kommentarer, testnavn, commit-meldinger, grennavn. Kun brukerrettet UI-tekst er norsk.
- Push som bulldetektor (repo-lokal credential helper er satt opp); for `gh`-kommandoer: `GH_TOKEN=$(gh auth token --user bulldetektor) gh …`.
- Ikke commit OpenWolf-filene (`.wolf/`, `.claude/`, `.codex/`, `CLAUDE.md`, `AGENTS.md`) uten at brukeren ber om det.
- Domenet er aldri hardkodet: hentes fra `PUBLIC_SITE_URL`.
- Komponenter bruker kun tema-tokens (`bg-surface`, `text-ink`, `text-accent` …), aldri rå farger.
- Portalen bruker alltid Kystlys (lyst; ingen mørk modus, `color-scheme: light`).
- All brukerrettet tekst på norsk bokmål; `<html lang="nb">`.
- Ruter importerer fra nøyaktig én slice (+ `$shared`); slicer importerer kun hverandres `index.ts`; `$shared` importerer aldri `$features`.
- Gratisnivå: ingen betalte tjenester, ingen eksterne webfonter.

## Review Focus

1. **Norske tegn:** «MøtOpp» og «ø/æ/å» skal vises korrekt i HTML og tittel → e2e asserter eksakt tekst `MøtOpp` (Task 2).
2. **Mobilbredde:** siden skal ikke få horisontal scroll på 375 px → e2e sjekker `scrollWidth <= innerWidth` (Task 2).
3. **Ukjent URL:** skal gi HTTP 404 med norsk feilside, ikke engelsk standardside → e2e (Task 2).
4. **Manglende/ugyldig `PUBLIC_SITE_URL`:** skal feile tydelig, ikke stille gi `undefined/…`-lenker → enhetstest (Task 3).
5. **Slice-grenser:** dyp import i en annen slice eller `$shared → $features` skal stoppe lint → enhetstest mot ESLint-API (Task 4).

---

## Filstruktur

| Fil                                                                                                                                                                  | Ansvar                                                                 |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| `package.json`, `pnpm-lock.yaml`, `svelte.config.js`, `vite.config.ts`, `tsconfig.json`, `wrangler.jsonc`, `playwright.config.ts`, `.prettierrc`, `eslint.config.js` | Fra `sv create`/`sv add`, justert                                      |
| `src/app.html`                                                                                                                                                       | `lang="nb"`, `color-scheme`                                            |
| `src/app.css`                                                                                                                                                        | Tailwind-import, `@theme inline`-mapping til tokens, import av Kystlys |
| `src/shared/theme/kystlys.css`                                                                                                                                       | Kystlys-tokens                                                         |
| `src/shared/config.ts` (+ `config.test.ts`)                                                                                                                          | `parseSiteUrl`                                                         |
| `src/shared/ui/SiteShell.svelte`                                                                                                                                     | Topp, `main`, bunn                                                     |
| `src/features/landing/LandingPage.svelte`, `index.ts`                                                                                                                | Landingsside-slice                                                     |
| `src/routes/+layout.svelte`, `+page.svelte`, `+error.svelte`                                                                                                         | Tynne ruter                                                            |
| `src/shared/architecture.test.ts`                                                                                                                                    | Tester slice-grensene via ESLint                                       |
| `e2e/landing.spec.ts`                                                                                                                                                | Akseptansetester for siden                                             |
| `.github/workflows/ci.yml`                                                                                                                                           | CI + deploy                                                            |
| `.env.example`, `README.md`                                                                                                                                          | Oppsett                                                                |

---

### Task 1: Scaffold og første kjøring

**Files:** alt i første rad i filstrukturen + `src/routes/+page.svelte` (midlertidig fra malen).

**Interfaces:**

- Produces: alias `$features` → `src/features`, `$shared` → `src/shared`; skript `dev`, `build`, `preview`, `check`, `lint`, `format`, `test` (= `vitest run`), `test:e2e` (= `playwright test`).

- [ ] **Step 1:** `git switch -c step-0-skeleton`
- [ ] **Step 2:** Scaffold i eksisterende repo-rot (ikke-tom mappe):
      `pnpm dlx sv@1.7.1 create . --template minimal --types ts --no-dir-check --add prettier eslint vitest="usages:unit" playwright="demo:no" tailwindcss sveltekit-adapter="adapter:cloudflare+cfTarget:workers" --install pnpm`
      Hvis add-on-syntaksen avvises: kjør `sv create` uten `--add`, deretter `pnpm dlx sv@1.7.1 add …` interaktivt med samme valg. Sjekk etterpå at `docs/`, `CLAUDE.md`, `AGENTS.md` og `.wolf/` er urørt (`git status`).
- [ ] **Step 3:** Legg til alias i `svelte.config.js` (`kit.alias`), `"engines": { "node": ">=26" }` og `"packageManager"` i `package.json`. `wrangler.jsonc`: `name: "motopp"`, `compatibility_flags: ["nodejs_compat"]`, `compatibility_date` = dagens dato.
- [ ] **Step 4:** Verifiser: `pnpm check` (0 feil), `pnpm build` (OK), `pnpm wrangler dev` svarer 200 på `/`.
- [ ] **Step 5:** Commit: `chore: scaffold SvelteKit with Cloudflare, Tailwind, Vitest, Playwright`

### Task 2: Kystlys-tema og landingsside-slice

**Files:**

- Create: `src/shared/theme/kystlys.css`, `src/shared/ui/SiteShell.svelte`, `src/features/landing/LandingPage.svelte`, `src/features/landing/index.ts`, `src/routes/+error.svelte`, `e2e/landing.spec.ts`
- Modify: `src/app.html`, `src/app.css`, `src/routes/+layout.svelte`, `src/routes/+page.svelte`

**Interfaces:**

- Produces: `export { default as LandingPage } from './LandingPage.svelte'` i `$features/landing`; `SiteShell` (default export, tar `children` snippet) i `$shared/ui/SiteShell.svelte`. Tailwind-klasser `bg-bg`, `bg-surface`, `text-ink`, `text-muted`, `text-accent`, `bg-accent`, `text-on-accent`, `border-line`, `font-title`, `font-body`, `rounded-card`.

- [ ] **Step 1: Skriv e2e-testene** i `e2e/landing.spec.ts`:

```ts
test('home page shows MøtOpp in Norwegian', async ({ page }) => {
	await page.goto('/');
	await expect(page.locator('html')).toHaveAttribute('lang', 'nb');
	await expect(page).toHaveTitle('MøtOpp');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('MøtOpp');
	await expect(page.getByRole('heading', { name: 'KSU IT-Forum' })).toBeVisible();
	await expect(page.getByRole('link', { name: 'Se møter på Meetup' })).toHaveAttribute(
		'href',
		'https://www.meetup.com/ksuitf/'
	);
});

test('no horizontal scroll on mobile', async ({ page }) => {
	await page.setViewportSize({ width: 375, height: 800 });
	await page.goto('/');
	const overflow = await page.evaluate(
		() => document.documentElement.scrollWidth - window.innerWidth
	);
	expect(overflow).toBeLessThanOrEqual(0);
});

test('unknown page returns Norwegian 404', async ({ page }) => {
	const res = await page.goto('/finnes-ikke');
	expect(res?.status()).toBe(404);
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Fant ikke siden');
	await expect(page.getByRole('link', { name: 'Til forsiden' })).toHaveAttribute('href', '/');
});
```

- [ ] **Step 2:** `pnpm test:e2e` → FAIL (tittel/overskrift mangler).
- [ ] **Step 3: Tema.** Temafila eier verdiene med prefiks `--t-`; Tailwind mapper til dem. Et nytt tema (steg 10) blir da bare en ny fil med de samme `--t-*`-navnene.
  - `kystlys.css`, under `:root, [data-theme='kystlys']`: `--t-bg: #f5f8fb; --t-surface: #ffffff; --t-ink: #10233a; --t-muted: #4a5d73; --t-accent: #0b5fa5; --t-on-accent: #ffffff; --t-line: #d6dee7; --t-font-title: Georgia, 'Times New Roman', serif; --t-font-body: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; --t-radius-card: 0.75rem; color-scheme: light;`
  - `app.css`: `@import 'tailwindcss';`, import av `kystlys.css` (relativ sti), og `@theme inline { --color-bg: var(--t-bg); --color-surface: var(--t-surface); … --font-title: var(--t-font-title); --font-body: var(--t-font-body); --radius-card: var(--t-radius-card); }`. Body: `bg-bg text-ink font-body`.
- [ ] **Step 4: Komponenter.**
  - `app.html`: `<html lang="nb" data-theme="kystlys">`, `<meta name="color-scheme" content="light">`.
  - `SiteShell`: header med lenke «MøtOpp» (`font-title`) til `/`; `<main class="mx-auto max-w-3xl px-4 …">`; footer «MøtOpp · Kristiansund» i `text-muted`.
  - `+layout.svelte`: importerer `../app.css`, rendrer `SiteShell` rundt `children`.
  - `LandingPage`: `<svelte:head><title>MøtOpp</title></svelte:head>`; h1 «MøtOpp»; ingress «Felles møteplass for faglige forum i Kristiansund.»; kort (`bg-surface border-line rounded-card`) med h2 «KSU IT-Forum», tekst «Kristiansund IT-Forum flytter fra Meetup til MøtOpp. Inntil videre finner du møtene våre på Meetup.» og lenke «Se møter på Meetup» → `https://www.meetup.com/ksuitf/` (`rel="noopener"`, `bg-accent text-on-accent`).
  - `+page.svelte`: kun `import { LandingPage } from '$features/landing'` + `<LandingPage />`.
  - `+error.svelte`: bruker `page` fra `$app/state`. 404 → h1 «Fant ikke siden», «Siden finnes ikke, eller den er flyttet.»; ellers h1 «Noe gikk galt», «Prøv igjen om litt. Hvis feilen vedvarer, si ifra til arrangøren.» Begge med lenke «Til forsiden» → `/`. Viser aldri `page.error.message` rått.
- [ ] **Step 5:** `pnpm test:e2e` → PASS. Se på siden i nettleser på 375 px og 1280 px.
- [ ] **Step 6:** Commit: `feat(landing): Kystlys theme and landing page`

### Task 3: `parseSiteUrl` i `$shared/config`

**Files:** Create `src/shared/config.ts`, `src/shared/config.test.ts`; Modify `.env.example` (`PUBLIC_SITE_URL=http://localhost:5173`).

**Interfaces:**

- Produces: `parseSiteUrl(raw: string | undefined): string` — returnerer origin uten avsluttende `/`; kaster `Error` med melding som inneholder `PUBLIC_SITE_URL` hvis tom eller ikke http(s)-URL. `siteUrl(): string` leser `env.PUBLIC_SITE_URL` fra `$env/dynamic/public` og kaller `parseSiteUrl`. (Brukes fra steg 2 for `.ics`/lenker; ingen bruker i steg 0 utover testen.)

- [ ] **Step 1: Test**

```ts
expect(parseSiteUrl('https://motopp.no/')).toBe('https://motopp.no');
expect(parseSiteUrl('https://staging.motopp.no')).toBe('https://staging.motopp.no');
expect(parseSiteUrl('http://localhost:5173')).toBe('http://localhost:5173');
expect(() => parseSiteUrl(undefined)).toThrow(/PUBLIC_SITE_URL/);
expect(() => parseSiteUrl('')).toThrow(/PUBLIC_SITE_URL/);
expect(() => parseSiteUrl('motopp.no')).toThrow(/PUBLIC_SITE_URL/);
expect(() => parseSiteUrl('ftp://motopp.no')).toThrow(/PUBLIC_SITE_URL/);
```

- [ ] **Step 2:** `pnpm test src/shared/config.test.ts` → FAIL.
- [ ] **Step 3:** Implementer med `new URL(raw)`; godta kun `http:`/`https:`; returner `url.origin`.
- [ ] **Step 4:** `pnpm test` → PASS.
- [ ] **Step 5:** Commit: `feat(shared): parseSiteUrl from PUBLIC_SITE_URL`

### Task 4: Slice-grenser i ESLint

**Files:** Modify `eslint.config.js`, `package.json` (dev-avhengighet `eslint-plugin-boundaries@7`); Create `src/shared/architecture.test.ts`.

**Interfaces:**

- Produces: element-typer `routes` (`src/routes/**`), `feature` (`src/features/*`, fanger slice-navn), `shared` (`src/shared/**`). Regler: `routes` → `feature` (kun `index.ts`) + `shared`; `feature` → samme slice fritt, annen slice kun `index.ts`, + `shared`; `shared` → kun `shared`. Alias `$features`/`$shared` må løses (settings for import-resolver mot `tsconfig`/`svelte.config` alias, eller `boundaries/elements` med mønster på aliasene).

- [ ] **Step 1: Test** i `architecture.test.ts` med `new ESLint({ cwd })` og `lintText(code, { filePath })`:

```ts
// tillatt
expect(
	await errors(`import { LandingPage } from '$features/landing';`, 'src/routes/+page.ts')
).toEqual([]);
expect(
	await errors(`import { parseSiteUrl } from '$shared/config';`, 'src/features/landing/x.ts')
).toEqual([]);
// forbudt: dyp import i annen slice
expect(
	await errors(`import X from '$features/landing/LandingPage.svelte';`, 'src/features/other/x.ts')
).not.toEqual([]);
// forbudt: shared → features
expect(
	await errors(`import { LandingPage } from '$features/landing';`, 'src/shared/x.ts')
).not.toEqual([]);
```

(`errors` = hjelper som returnerer `ruleId` for meldinger fra `boundaries/*`. Fiktiv slice `other` trenger en fil på disk for oppløsning: lag `src/features/other` i en temp-fixture eller bruk `src/features/landing` som mål fra en `filePath` i en ikke-eksisterende slice — velg det som gjør at resolveren finner målet.)

- [ ] **Step 2:** `pnpm test src/shared/architecture.test.ts` → FAIL (ingen regler ennå). Bekreft mot `eslint-plugin-boundaries` sin dokumentasjon for v7 hvilken regel som håndterer entry-point (`boundaries/entry-point` / `boundaries/element-types` eller nyere `boundaries/dependencies`).
- [ ] **Step 3:** Konfigurer regler i `eslint.config.js` (gjelder `.ts` og `.svelte`).
- [ ] **Step 4:** `pnpm test` og `pnpm lint` → PASS (eksisterende kode bryter ingen regler).
- [ ] **Step 5:** Commit: `chore(lint): enforce slice boundaries with eslint-plugin-boundaries`

### Task 5: CI og deploy

**Files:** Create `.github/workflows/ci.yml`; Modify `README.md`.

- [ ] **Step 1:** Workflow på `pull_request` og `push` til `main`:
  - Jobb `verify` (ubuntu-latest): `pnpm/action-setup`, `actions/setup-node` (node 26, pnpm-cache), `pnpm install --frozen-lockfile`, `pnpm lint`, `pnpm check`, `pnpm test`, `pnpm exec playwright install --with-deps chromium`, `pnpm build`, `pnpm test:e2e`. Env: `PUBLIC_SITE_URL=http://localhost:4173`.
  - Jobb `deploy` (needs `verify`, kun `push` til `main`): `pnpm build` med `PUBLIC_SITE_URL` fra repo-variabel `vars.PUBLIC_SITE_URL`, deretter `pnpm wrangler deploy`. Secrets `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`.
  - Jobb `preview` (needs `verify`, kun PR fra samme repo): `pnpm wrangler versions upload`; preview-URL vises i loggen.
- [ ] **Step 2:** README: hva MøtOpp er, krav (Node 26, pnpm), kommandoer, miljøvariabler, nødvendige GitHub-secrets/variabler, lenke til spesifikasjon og veikart.
- [ ] **Step 3:** Lokal sluttsjekk: `pnpm lint && pnpm check && pnpm test && pnpm build && pnpm test:e2e` grønt; `git log --format='%ae %ce' main..` uten `kontali`.
- [ ] **Step 4:** Commit: `ci: lint, typecheck, tests and deploy to Cloudflare Workers`
- [ ] **Step 5 (krever bruker):** Brukeren oppretter GitHub-repo på privat konto, legger til secrets/variabel og Cloudflare-konto. Deretter push gren → PR → CI grønn → merge → verifiser at `*.workers.dev` viser landingssiden. Oppdater `.wolf/STATUS.md`.
