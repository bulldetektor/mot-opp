# MøtOpp — stegvis implementasjonsplan (veikart)

## Kontekst

Designspesifikasjonen ([../specs/2026-11-25-motopp-design.md](../specs/2026-11-25-motopp-design.md)) er ferdig, men repoet har ingen kode ennå. Spesifikasjonens §16 lister en byggerekkefølge som er lagdelt (skjema → auth → møter → e-post …). Du ønsker i stedet å bygge **stegvis**: hvert steg skal gi noe som faktisk kan kjøres, vises og testes før neste steg starter.

Denne planen deler derfor løsningen i 14 vertikale steg. Hvert steg:

- gir en synlig, demonstrerbar endring (se «Demo» per steg),
- tar bare med de tabellene, RLS-policyene og testene steget selv trenger (skjemaet vokser migrering for migrering),
- bygges på egen gren → PR → CI grønn → merge til `main` → deploy,
- får sin egen detaljerte TDD-oppgaveplan i `docs/superpowers/plans/` rett før det bygges (ikke alt på forhånd — detaljer for steg 9 skrevet nå ville vært utdatert når vi kommer dit).

Steg 0 er detaljert nederst og kan startes rett etter godkjenning.

## Gjennomgående regler (fra spesifikasjonen)

- SvelteKit + Svelte 5 + TypeScript, `adapter-cloudflare`, Tailwind v4 med tema-tokens (komponenter bruker kun tokens).
- All forretningslogikk i SvelteKit-serverruter. Service role-nøkkel kun på server.
- Hver migrering som oppretter tabell: RLS på + eksplisitte grants til `anon`/`authenticated`/`service_role` + pgTAP-test.
- Lenker fra e-post muterer aldri ved GET (bekreftelsesside → POST).
- Brukerrettet tekst på norsk; aldri rå exceptions.
- Domenet er miljøvariabel, ikke hardkodet.
- Alt skal kunne driftes på gratisnivå.

## Arkitekturprinsipp: vertical slice architecture

Koden organiseres etter **brukstilfelle**, ikke etter teknisk lag. Det finnes ingen globale `services/`, `repositories/` eller `components/`-mapper.

```
src/
  routes/                 # kun tynn ruting: +page.svelte / +page.server.ts / +server.ts
                          # som kaller én slice. Ingen forretningslogikk her.
  features/               # import: #features/<slice> (kun index.ts)
    join-forum/           # én slice = ett brukstilfelle
      join-forum.server.ts    # handler: validering, DB-kall, e-post
      JoinForumForm.svelte    # UI som bare denne slicen bruker
      confirm-email.ts        # e-postmalen slicen eier
      join-forum.test.ts      # tester ligger sammen med slicen
      index.ts                # slicens offentlige flate
    rsvp/
    send-invitation/
    ...
  shared/                 # import: #shared/<sti>.<ext> — kun teknisk infrastruktur uten domeneregler
    supabase/  email/  tokens/  theme/  ui/
supabase/migrations/      # én migrering per slice-behov, navngitt etter slicen
```

Regler:

1. **Én slice eier hele brukstilfellet** fra skjema/rute til SQL: validering, spørringer, mal og tester ligger i samme mappe. En slice skal kunne leses, endres og slettes uten å lete andre steder.
2. **Ruter er tynne.** `src/routes/**` importerer fra nøyaktig én slice (pluss `#shared`) og videresender `load`/`actions`.
3. **Slicer importerer ikke hverandres innmat.** Trenger en slice noe fra en annen, går det via den andres `index.ts` — og bare når det er samme domeneregel (f.eks. `send-invitation` bruker RSVP-lenken fra `rsvp`). Ellers: dupliser heller noen linjer.
4. **`shared/` er for infrastruktur, ikke domene:** Supabase-klient, `EmailSender`, HMAC-tokens, tema-tokens, generiske UI-primitiver (knapp, felt). Noe flyttes hit først når en tredje slice trenger det.
5. **Ingen felles datalag.** Hver slice skriver sine egne spørringer mot Supabase (typene genereres fra skjemaet). Databasen, RLS og pgTAP-testene er den delte kontrakten.
6. **Håndheves i CI:** `eslint-plugin-boundaries` (`boundaries/dependencies` + `boundaries/no-unknown-files`) stopper import på tvers av slicer utenom `index.ts`, og import av slicer fra `src/shared`. Rotfiler i `src/` (hooks, `env.ts`) har samme rettigheter som ruter. Testet i `src/shared/architecture.test.ts`.

Dette passer med den stegvise leveransen: hvert steg i tabellen under legger til én eller noen få slicer, og rører i liten grad eksisterende.

## Stegene

| #   | Steg                             | Demo når steget er ferdig                                                                                                                                    | Nye slicer (`src/features/`)                                         | Spes.                    |
| --- | -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------- | ------------------------ |
| 0   | **Skjelett + landingsside**      | En enkel MøtOpp-landingsside ligger ute på Cloudflare; CI kjører lint, typesjekk, tester og deploy                                                           | `landing`                                                            | §3, §9, §15              |
| 1   | **Forum fra database**           | `/` lister forum fra Supabase; `/ksuitf` viser forumsiden. KSU IT-Forum opprettes via seed                                                                   | `list-forums`, `view-forum`                                          | §4 `forums`, §6          |
| 2   | **Møter (lesevisning)**          | Forumsiden viser kommende/tidligere møter; møteside med tid/sted og rik tekst; `.ics` per møte og `calendar.ics`                                             | `view-event`, `list-events`, `calendar-feed`                         | §4 `events`, §6, §7      |
| 3   | **E-postavklaring + innlogging** | Leverandør konkludert (Scaleway-spike); logg inn med magic link; `/me` viser og redigerer profil                                                             | `sign-in`, `edit-profile` (+ `shared/email`)                         | §16.0, §8, §4 `profiles` |
| 4   | **Bli med i forum**              | Skjema → bekreftelses-e-post (Mailpit) → bekreft → `subscribed`. «Følg»-knapp for innloggede, brytere på `/me`, `join?source=`                               | `join-forum`, `follow-forum`                                         | §4, §5, §6               |
| 5   | **Admin: møter**                 | Arrangør oppretter, redigerer (Tiptap, bilder), publiserer og registrerer historiske møter i `/admin/[forum]`                                                | `edit-event`, `publish-event`, `record-historical-event`             | §6 admin, §7             |
| 6   | **Påmelding til møte**           | Innlogget medlem melder seg på/av på møtesiden; deltakerantall vises; arrangør ser deltakerliste og CSV-eksport; «mine påmeldinger» på `/me`                 | `rsvp`, `list-attendees`, `my-rsvps`                                 | §4 `rsvps`               |
| 7   | **Invitasjoner**                 | Forhåndsvisning + testmail; «Send invitasjon» til alle `subscribed`; påmelding med ett klikk fra e-post (signert lenke); `List-Unsubscribe`, avmeldingslenke | `send-invitation`, `rsvp-by-link` (+ `shared/tokens`)                | §5, §8                   |
| 8   | **Leveransestatus**              | Webhook oppdaterer `email_log`; hard bounce/klage → avmeldt; statistikk og «send på nytt» i admin                                                            | `email-webhook`, `delivery-stats`, `resend-failed`                   | §8 webhooks              |
| 9   | **Påminnelser + avlysning**      | Cron Trigger sender påminnelse 20–28 t før; avlysning sender e-post til påmeldte                                                                             | `send-reminders`, `cancel-event`                                     | §6 planlagt jobb         |
| 10  | **Temaer + forum-innstillinger** | Terminal-tema; aksentfarge med kontrastvalidering; logo; innstillingsside med live forhåndsvisning                                                           | `forum-settings` (+ `shared/theme`)                                  | §9                       |
| 11  | **GDPR**                         | Last ned mine data; slett profil (sletting + anonymisering + kvittering); slettelenke i e-post; `/privacy`                                                   | `export-my-data`, `delete-profile`, `privacy-policy`                 | §10                      |
| 12  | **Overgangsverktøy**             | QR-visning, CSV-import av medlemmer, medlemsliste/roller, overgangsstatistikk per kilde                                                                      | `qr-display`, `import-members`, `manage-members`, `transition-stats` | §11                      |
| 13  | **Drift + lansering**            | Sentry + cron-monitor, nattlig `pg_dump` til R2 (restore testet), staging, DMARC, databehandleravtaler, manuell sjekk i Gmail/Outlook                        | — (infrastruktur)                                                    | §12, §15                 |

Steg 4 sender ingen forum-e-post; signerte lenker og avmeldingslenke kommer med første forum-e-post i steg 7.

Slice-navnene er veiledende; endelig inndeling settes i hvert stegs detaljplan.

### Avhengigheter og begrunnelse for rekkefølgen

- **0 → 1 → 2** gir en offentlig, nyttig side tidlig (uten innlogging og uten e-post).
- **Steg 3 må løse e-postleverandør før noe med auth går i produksjon:** Supabase sin innebygde SMTP er sterkt begrenset, og spesifikasjonen krever avklaring av Scaleway-hendelser før e-postmodulen bygges. Spiken er første oppgave i steg 3.
- **4 før 5–7:** medlemskap og roller må finnes før admin (rollekontroll) og invitasjoner (mottakerliste).
- **6 før 7:** RSVP-logikken bygges og testes for innloggede først; steg 7 gjenbruker den bak signerte lenker.
- **10, 11 og 12 er uavhengige av hverandre** og kan byttes om. 11 (GDPR) må være ferdig før ekte medlemmer inviteres.
- **«Opprette forum»:** spesifikasjonen har ingen selvbetjent opprettelse av forum i v1. Forum opprettes via seed/SQL i steg 1 og redigeres i innstillinger i steg 10.

### Arbeidsflyt per steg

1. Skriv detaljert oppgaveplan: `docs/superpowers/plans/ÅÅÅÅ-MM-DD-steg-N-<navn>.md` (TDD-oppgaver med filer, signaturer, tester).
2. Bygg på gren `step-N-<name>` (engelsk), test-først. All kode, testnavn og commit-meldinger på engelsk; kun UI-tekst er norsk.
3. Verifiser: `pnpm lint && pnpm check && pnpm test`, pgTAP (`supabase test db`), Playwright mot lokal Supabase + Mailpit, og manuell demo av punktet i tabellen.
4. PR → CI grønn → merge → deploy. Oppdater `.wolf/STATUS.md`.

### Hva du må gjøre selv underveis (kontoer/hemmeligheter)

| Før steg | Manuelt                                                                                                  |
| -------- | -------------------------------------------------------------------------------------------------------- |
| 0        | GitHub-repo med remote; Cloudflare-konto + API-token som GitHub-secret; (valgfritt nå) koble `motopp.no` |
| 1        | Supabase-prosjekt (EU, Free) for produksjon                                                              |
| 3        | Scaleway-konto, verifiser `post.motopp.no` (SPF/DKIM), SMTP inn i Supabase Auth                          |
| 4        | Cloudflare Turnstile-nøkler                                                                              |
| 13       | Sentry-prosjekt, R2-bøtte, staging-prosjekt, databehandleravtaler                                        |

## Steg 0 i detalj: skjelett + landingsside

> **Merk (etter bygging):** Prosjektet ble generert med SvelteKit 3, ikke 2. Tabellen under er historisk. Gjeldende konvensjoner: ingen `svelte.config.js` (konfig i `vite.config.ts`); alias via `package.json` `imports` (`#features/<slice>`, `#shared/<sti>.<ext>`); miljøvariabler i `src/env.ts` (`defineEnvVars`, lest fra `$app/env/public|private`); e2e-tester ligger ved slicen som `*.e2e.ts`; interne lenker bruker `resolve()` fra `$app/paths`; `PUBLIC_SITE_URL` sendes til Workeren med `--var`, aldri hardkodet.

**Mål:** kjørbar SvelteKit-app med Kystlys-tema og en statisk landingsside, deployet til Cloudflare Workers via CI.

**Valg:** pnpm, Node 22, `sv create` (minimal mal, TypeScript) med tilleggene tailwindcss, eslint, prettier, vitest, playwright og `sveltekit-adapter` (cloudflare).

**Filer (alle nye):**

| Fil                                                                   | Innhold                                                                                                                                                                                                     |
| --------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `package.json`, `svelte.config.js`, `vite.config.ts`, `tsconfig.json` | Fra `sv create`; skript `dev`, `build`, `check`, `lint`, `test`, `test:e2e`                                                                                                                                 |
| `wrangler.jsonc`                                                      | `name: "motopp"`, `compatibility_date`, `nodejs_compat`, assets-binding                                                                                                                                     |
| `src/app.html`                                                        | `lang="nb"`                                                                                                                                                                                                 |
| `src/app.css`                                                         | Tailwind v4-import; `@theme inline` som mapper `bg-surface`, `text-ink`, `text-accent`, `font-title` osv. til CSS-variabler                                                                                 |
| `svelte.config.js` (alias)                                            | `$features` → `src/features`, `$shared` → `src/shared`                                                                                                                                                      |
| `src/shared/theme/kystlys.css`                                        | Tema-tokens under `[data-theme="kystlys"]`: lys bakgrunn, serif-titler, havblå aksent, radius                                                                                                               |
| `src/shared/config.ts` + `config.test.ts`                             | `siteUrl` fra `PUBLIC_SITE_URL` (domenet ikke hardkodet); Vitest: leses fra miljøvariabel, uten avsluttende `/`                                                                                             |
| `src/shared/ui/SiteShell.svelte`                                      | Topp og bunn (brukes av layout)                                                                                                                                                                             |
| `src/features/landing/LandingPage.svelte` + `index.ts`                | Landingsside: «MøtOpp», én setning om hva det er, kort «KSU IT-Forum flytter hit» med lenke til Meetup inntil videre                                                                                        |
| `src/routes/+layout.svelte`                                           | Tynn: `data-theme="kystlys"` + `SiteShell`                                                                                                                                                                  |
| `src/routes/+page.svelte`                                             | Tynn: rendrer `LandingPage` fra `$features/landing`                                                                                                                                                         |
| `src/routes/+error.svelte`                                            | Vennlig norsk feilside                                                                                                                                                                                      |
| `eslint.config.js`                                                    | Slice-grenser: ingen import på tvers av `src/features/*` utenom `index.ts`; `$shared` får ikke importere `$features`; `src/routes` får ikke inneholde forretningslogikk-importer utenom slicer og `$shared` |
| `e2e/landing.spec.ts`                                                 | Playwright: `/` har `<html lang="nb">`, `h1` «MøtOpp», synlig forumkort; ukjent sti gir norsk 404                                                                                                           |
| `.github/workflows/ci.yml`                                            | PR + `main`: install, lint, check, vitest, playwright, build. På `main`: `wrangler deploy`. På PR: `wrangler versions upload` (preview-URL)                                                                 |
| `.env.example`, `.gitignore`, `README.md`                             | Miljøvariabler og kommandoer                                                                                                                                                                                |

**Rekkefølge:** scaffold → tema-tokens + Tailwind-mapping → skriv Playwright-test (feiler) → landingsside → config-test + config → CI-workflow → første deploy.

**Verifisering av steg 0:**

- `pnpm lint && pnpm check && pnpm test && pnpm test:e2e` er grønne lokalt.
- En bevisst ulovlig import (slice → annen slices innmat) får `pnpm lint` til å feile; fjernes igjen.
- `pnpm build && pnpm wrangler dev` viser landingssiden i Workers-runtime.
- CI er grønn på PR og viser preview-URL; etter merge svarer `*.workers.dev` (eller `motopp.no`) med landingssiden.

## Git-identitet (privat prosjekt)

Alle commits skal bruke privat e-post `kjetil.klaussen@gmail.com` — aldri `@kontali`. Status nå: repoet har ingen lokal `user.email`, så global jobb-identitet («Kjetil Klaussen (Kontali)» / `@kontali.no`) arves, og de tre eksisterende commitene bærer den. Ingen remote er satt opp ennå.

- Før første commit: `git config --local user.email kjetil.klaussen@gmail.com` og `git config --local user.name "Kjetil Klaussen"` i dette repoet (global config røres ikke).
- Skriv om de tre eksisterende commitene (avklart): `git rebase --root --exec "git commit --amend --no-edit --reset-author"` med lokal identitet satt, slik at både forfatter og committer blir privat. Trygt fordi ingenting er pushet; hashene endres.
- Kontroller med `git log --format='%an <%ae> | %cn <%ce>'` at ingen linje inneholder `kontali`.
- Regelen lagres i minnet og i `.wolf/cerebrum.md` slik at den gjelder i senere økter.
- CI/deploy-oppsett (GitHub, Cloudflare, Supabase, Scaleway, Sentry) knyttes til private kontoer, ikke jobbkontoer.

## Fremdrift

- [x] Lokal git-identitet satt og historikken skrevet om (2026-11-28).
- [x] Veikart lagret; vertical slice-prinsippet ført inn i spesifikasjonens §3.
- [ ] Steg 0: detaljert oppgaveplan → `2026-11-28-steg-0-skjelett-landingsside.md`.
