# MøtOpp — designspesifikasjon

**Dato:** 2026-11-25
**Status:** Til gjennomgang
**Eier:** Kjetil Klaussen (Kristiansund IT-Forum)

## 1. Bakgrunn og mål

Kristiansund IT-Forum organiseres i dag via Meetup (meetup.com/ksuitf). Mange medlemmer rapporterer at e-postvarsler fra Meetup ikke kommer frem, og Meetup gir ikke arrangører tilgang til medlemmenes e-postadresser.

MøtOpp er en egen, felles portal for faglige forum i Kristiansund. Første forum ut er KSU IT-Forum; datamodellen støtter flere forum (f.eks. Ocean Network, Petropolen) fra dag én.

**Mål**

- Forumene eier sine egne medlemslister og data.
- Invitasjoner og påminnelser havner faktisk i innboksen (eget avsenderdomene med SPF/DKIM/DMARC, leveransestatus synlig for arrangør).
- Enkelt for arrangør å publisere et møte; ett klikk for medlemmer å melde seg på/av.
- Lav drifts- og vedlikeholdsbyrde.
- GDPR-vennlig: samtykke, avmelding, innsyn og sletting.

**Suksesskriterier**

- Arrangør kan opprette, publisere og sende invitasjon til et møte uten teknisk hjelp.
- Leveransestatus (levert / bounce / klage) er synlig per utsendelse.
- De aktive Meetup-medlemmene er flyttet over innen overgangsperioden (ca. tre møter).

**Ikke-mål (v1)**

Venteliste/kapasitetstak, matpreferanser, strukturert program per møte, OAuth-innlogging, lys/mørk-bryter per bruker, egendefinert CSS per forum, automatisk import fra Meetup-API.

## 2. Navn og domener

- Merkenavn: **MøtOpp**
- Domener: `motopp.no` (primær), `møtopp.no`, `møt-opp.no`, `mot-opp.no` (alle 301-videresendt til `motopp.no` via Cloudflare).
- E-post sendes kun fra ASCII-domenet: underdomene `post.motopp.no`.
- Domenet er konfigurerbart (miljøvariabel), ikke hardkodet.

## 3. Arkitektur

| Lag                       | Valg                                                                                  |
| ------------------------- | ------------------------------------------------------------------------------------- |
| Frontend + server         | SvelteKit (`adapter-cloudflare`), Svelte 5, TypeScript                                |
| Styling                   | Tailwind CSS v4, temaer som CSS custom properties                                     |
| Database / auth / storage | Supabase Free (Postgres, Auth med magic link, Storage), EU-region                     |
| E-post                    | Scaleway Transactional Email (også som SMTP for Supabase Auth); Resend som alternativ |
| Hosting / DNS             | Cloudflare Workers + Cloudflare DNS                                                   |
| Planlagte jobber          | Cloudflare Cron Triggers                                                              |
| Backup-lagring            | Cloudflare R2                                                                         |
| Rik tekst                 | Tiptap                                                                                |
| Overvåkning               | Sentry (feil + cron-monitor)                                                          |
| CI/CD                     | GitHub Actions                                                                        |

All forretningslogikk ligger i SvelteKit-serverruter (én kodebase, ett språk). Supabase brukes som database/auth, ikke som funksjonsplattform.

**Kodeorganisering — vertical slice architecture:** koden organiseres per brukstilfelle i `src/features/<slice>/` (handler, UI, e-postmal og tester samlet, offentlig flate via `index.ts`). `src/routes/` er kun tynn ruting som kaller én slice. `src/shared/` inneholder kun teknisk infrastruktur uten domeneregler (Supabase-klient, `EmailSender`, tokens, tema, UI-primitiver). Ingen felles service-/repository-lag; slicer importerer ikke hverandres innmat. Grensene håndheves med ESLint i CI. Detaljer i `docs/superpowers/plans/2026-11-28-motopp-veikart.md`.

**Kostnadsprinsipp:** Løsningen skal kunne driftes gratis (utenom domener) til flere forum deler kostnaden. Alle valg over har gratisnivå som dekker forventet volum (~150 medlemmer, 1–2 møter/mnd, ~400–500 e-poster/mnd). Oppgradering (Supabase Pro m.m.) er en driftsbeslutning, ikke en kodeendring.

## 4. Datamodell

Alle tabeller har RLS aktivert.

### `forums`

`id`, `slug` (unik, f.eks. `ksuitf`), `name`, `description`, `logo_path`, `theme` (`kystlys` | `terminal`), `accent_color` (nullable, hex), `sender_name`, `reply_to`, `is_active`, `created_at`.

### `profiles`

`id` (= `auth.users.id`), `email` (unik), `name`, `company` (nullable), `created_at`.

### `forum_memberships`

`forum_id`, `profile_id`, `role` (`member` | `organizer` | `owner`), `status` (`pending` | `subscribed` | `unsubscribed`), `status_reason` (nullable: `user`, `hard_bounce`, `complaint`), `consent_at`, `source` (`signup` | `qr` | `meetup` | `csv-import` | …), `created_at`. PK (`forum_id`, `profile_id`).

### `events`

`id`, `forum_id`, `slug`, `title`, `starts_at`, `ends_at`, `venue_name`, `venue_address`, `map_url`, `description_json` (Tiptap JSON), `status` (`draft` | `published` | `cancelled`), `is_historical` (bool), `manual_attendee_count` (int, nullable), `invitation_sent_at`, `reminder_sent_at`, `created_at`. Unik (`forum_id`, `slug`).

### `rsvps`

`id`, `event_id`, `profile_id` (nullable, `ON DELETE SET NULL`), `response` (`going` | `not_going`), `is_anonymous` (bool, standard false — «vis meg som anonym for andre deltakere»; arrangør ser alltid alle), `responded_at`. Unik (`event_id`, `profile_id`) `WHERE profile_id IS NOT NULL`. Avmelding setter `response = 'not_going'`; raden slettes ikke.

### `email_log`

`id`, `forum_id`, `event_id` (nullable), `profile_id` (nullable, `ON DELETE SET NULL`), `recipient_email` (nullable — nulles ved sletting), `kind` (`invitation` | `reminder` | `cancellation` | `confirm_subscription` | `deletion_receipt`), `provider_message_id`, `status` (`queued` | `sent` | `delivered` | `bounced` | `complained` | `failed`), `created_at`, `updated_at`. Unik (`event_id`, `profile_id`, `kind`) der `event_id` og `profile_id` ikke er NULL (idempotens).

### Antall deltakere

- Når `manual_attendee_count` er satt (faktisk oppmøte, registrert av arrangør etter møtestart; påkrevd for historiske møter), vises den som «Oppmøte: N».
- Ellers: `count(rsvps where response = 'going')` (inkluderer anonymiserte rader), vist som «N påmeldte» / «1 påmeldt». «Ingen påmeldte ennå» vises bare før møtet er slutt; etter slutt med 0 påmeldte vises ingenting. Avlyste møter viser ingen antall.
- Navn: før møtet er slutt ser innloggede brukere hvem som kommer (anonyme telles, men navngis ikke); etter slutt vises bare antallet. Arrangør ser alltid hele listen.

## 5. Signerte lenker

E-postlenker (påmelding til møte, avmelding fra forum, slett meg) bærer en HMAC-signert token:

- Payload: `{ kid, profile_id, scope (forum_id/event_id), action, exp? }`
- `kid` identifiserer signeringsnøkkel → nøkkelrotasjon uten å bryte gamle lenker.
- Hemmeligheter ligger som miljøvariabler, aldri i databasen.
- Utløp: avmeldingslenker utløper aldri; møtelenker gyldige til møteslutt; magic link følger Supabase-standard.
- **Lenker muterer aldri ved GET.** De åpner en bekreftelsesside; handlingen utføres ved POST (knappetrykk). Beskytter mot e-postskannere (Outlook/Defender m.fl.) som følger lenker automatisk.

## 6. Sider og flyt

URL-er (stier og query-parametre) er alltid på engelsk; teksten på sidene er på norsk bokmål.

### Offentlig

- `/` — portal: kommende møter på tvers av forum (merket med forumets aksentfarge), forumliste.
- `/[forum]` — forumside: beskrivelse, kommende og tidligere møter (med deltakerantall), påmeldingsboks.
- `/[forum]/join` — delbar påmeldingsside; leser `?source=` til `source`.
- `/[forum]/[event]` — møteside: beskrivelse, tid/sted, `.ics`-nedlasting, påmelding. Innloggede brukere ser navn på påmeldte før møtet er slutt; påmeldingen stenger ved møtestart.
- `/[forum]/calendar.ics` — abonnerbar kalender.
- `/privacy` — personvernerklæring.

### Påmelding til forum (dobbel opt-in)

Skjema (e-post, navn, samtykke) → membership `pending` → bekreftelses-e-post → klikk + bekreft → `subscribed`, `consent_at` settes. Beskyttet med Cloudflare Turnstile og rate limiting per IP og e-post.

### Én bruker, mange forum

Én profil (én e-postadresse) kan være medlem av vilkårlig mange forum via `forum_memberships`. Det skal være enkelt å melde seg inn i flere:

- **Innlogget bruker** på `/[forum]` eller `/[forum]/join`: knappen «Følg {forum}» melder inn med ett klikk. E-postadressen er allerede verifisert, så ingen ny bekreftelses-e-post; `consent_at` og `source` lagres per forum.
- **Ikke innlogget, men kjent e-post:** skjemaet er det samme. Dersom profilen finnes, sendes én e-post med lenke som både bekrefter medlemskapet og logger inn (ingen ny profil, navn beholdes). Svaret på skjermen er det samme uansett om e-posten er kjent eller ikke (avslører ikke hvem som er medlem).
- **Etter bekreftelse av første forum:** bekreftelsessiden viser «Andre forum på MøtOpp» med avkrysning for å følge flere med én gang.
- **`/me`:** viser _alle_ aktive forum med bryter «Følger / Følger ikke», ikke bare de man allerede er medlem av.
- **E-post-footer:** lenke «Se andre forum på MøtOpp» (til portalen).
- Samtykke registreres alltid per forum — innmelding i ett forum gir aldri automatisk invitasjoner fra et annet.

### Medlemsside `/me` (magic link)

Profil, bryter for alle forum (følg/slutt å følge), mine påmeldinger, **Last ned mine data** (JSON), **Slett profilen min**.

### Administrasjon `/admin/[forum]` (rolle `organizer`/`owner`)

- **Møter:** opprett/rediger med Tiptap og e-postforhåndsvisning; publiser; send testmail til meg selv; **Send invitasjon** (eksplisitt handling, ikke automatisk ved publisering); avlys (sender avlysning til påmeldte); registrer historiske møter (sender aldri e-post).
- **Deltakere:** liste per møte, antall, CSV-eksport (anonymiserte rader vises som «Slettet bruker»).
- **Medlemmer:** liste, CSV-import (→ `pending` + bekreftelses-e-post), tildel arrangørrolle, leveransestatistikk.
- **Overgang:** medlemsvekst over tid fordelt på kilde.
- **QR-visning** `/admin/[forum]/qr`: fullskjerm QR til `join?source=qr`.
- **Forum-innstillinger:** tema, aksentfarge, logo, avsendernavn — med live forhåndsvisning av forumside og invitasjon.

### Planlagt jobb

Cloudflare Cron Trigger hver time → `scheduled`-handler i Workeren, som kjører påminnelsesjobben (samme logikk eksponeres også som `POST /api/cron/reminders`, autentisert med delt hemmelighet, for manuell kjøring/test). Sender påminnelse til påmeldte for møter som starter om 20–28 timer og har `reminder_sent_at IS NULL`.

Jobben gjør alltid minst ett databasekall, slik at Supabase Free-prosjektet ikke regnes som inaktivt og settes på pause.

## 7. Rik tekst (Tiptap)

- Tillatte noder/marks (samme sett i editor, web og e-post): avsnitt, overskrift (H2–H3), fet, kursiv, lenke, punkt-/nummerliste, bilde (Supabase Storage), sitat, horisontal linje.
- Lagres som JSON (`description_json`).
- Rendres med to rene funksjoner: `renderWebHtml(json, theme)` og `renderEmailHtml(json, theme)` (inline-stiler, e-postsikre tagger).
- Rensing (sanitering) på server før lagring og ved rendering.

## 8. E-post

- **Leverandør:** Scaleway Transactional Email (EU, 300 gratis/mnd, deretter ca. €0,25 per 1 000, ingen døgngrense som hindrer utsendelse til hele forumet, ingen leverandørlogo i e-post). Resend er dokumentert alternativ (bedre DX, men gratisnivået har 100 e-poster/døgn).
- **Avklares først i implementasjonen:** hvordan Scaleway leverer leveransehendelser (delivered, bounce, klage) tilbake til appen (webhooks via Scaleway Topics and Events eller tilsvarende). Hvis det ikke lar seg gjøre på en robust måte, vurderes Resend/Brevo på nytt før e-postmodulen bygges.
- Domene `post.motopp.no` verifisert hos leverandøren (SPF, DKIM); DMARC `p=none` → `quarantine` etter innkjøring.
- Avsender: `«{forum.sender_name}» <{forum.slug}@post.motopp.no>`, Reply-To = forumets arrangøradresse.
- Én e-post per mottaker (personlige lenker), sendt i batcher med begrenset samtidighet innenfor leverandørens rate limits.
- `List-Unsubscribe` og `List-Unsubscribe-Post` (one-click) på alle forum-utsendelser.
- HTML + ren tekst.
- **Idempotens:** `invitation_sent_at` / `reminder_sent_at` settes i samme transaksjon som utsendelsen reserveres; hver (event, mottaker, kind) har én rad i `email_log` (unik), og det sendes aldri på nytt for en rad som allerede er `sent` eller senere.
- **Feil:** feilede sendinger logges som `failed` og kan sendes på nytt fra admin.
- **Webhooks** `/api/webhooks/email` (leverandørens signatur verifiseres): oppdaterer `email_log.status`. Hard bounce eller klage → membership `unsubscribed` med `status_reason`.
- **Maler:** invitasjon, påminnelse, avlysning, bekreft påmelding til forum, slettekvittering.
- **Grensesnitt:** `EmailSender` med implementasjonene `ScalewaySender` (prod/staging), `MailpitSender` (lokalt), `InMemorySender` (tester). Leverandørbytte (Resend, Cloudflare Email Service m.fl.) = ny implementasjon + ny webhook-adapter, ingen endring i resten av koden.
- Supabase Auth bruker Scaleway som SMTP slik at magic links sendes fra samme domene.
- `email_log.resend_id` heter `provider_message_id` (leverandørnøytralt).

## 9. Temaer

- Tema = sett med CSS custom properties (farger, fonter, radius, knappestil). Komponenter bruker kun tokens; Tailwind v4 mappes til tokens (`bg-surface`, `text-accent`, …).
- **v1-temaer:**
  - **Kystlys** — lyst, serif-titler, havblå aksent. Standard.
  - **Terminal** — mørkt, monospace-detaljer, teal aksent.
- Nytt tema = ny token-fil, ingen komponentendringer.
- Per forum: `theme`, valgfri `accent_color` (kontrast valideres mot temaets bakgrunn, WCAG AA, før lagring), logo.
- Forumsider bruker forumets tema. Portal (`/`, `/me`, `/privacy`) og admin bruker alltid Kystlys.
- E-post bruker alltid lys bakgrunn; temaet styrer aksentfarge, overskriftsfont og logo.

## 10. GDPR

- **Samtykke:** dobbel opt-in, `consent_at` lagres.
- **Avmelding:** one-click i hver e-post, bryter per forum på `/me`.
- **Innsyn/portabilitet (art. 20):** «Last ned mine data» som JSON (profil, medlemskap, påmeldinger).
- **Sletting (art. 17):** fra `/me` og fra lenke i hver e-post (bekreftelsesside, POST).
  - Slettes: `auth.users`, `profiles`, `forum_memberships`, påmeldinger til **fremtidige** møter.
  - Anonymiseres: påmeldinger til **tidligere** møter (`profile_id → NULL`), `email_log` (`profile_id`, `recipient_email → NULL`). Historiske deltakertall bevares.
  - Kontakt fjernes også hos e-postleverandøren dersom den lagrer kontaktlister (f.eks. undertrykkelseslister beholdes kun med hash eller fjernes etter leverandørens muligheter).
  - Slettekvittering sendes.
  - Siste `owner` av et forum kan ikke slette seg før eierskap er overført (tydelig feilmelding).
  - Backup-rotasjon beskrives i personvernerklæringen.
- **Databehandleravtaler** med Supabase, Scaleway og Cloudflare.

## 11. Overgang fra Meetup

Meetup utleverer ikke e-post; medlemmer må registrere seg selv.

**Funksjoner:** `join`-side med kildesporing, QR-visning, overgangsstatistikk, manuell registrering av historiske møter med deltakertall, CSV-import med bekreftelse (for forum som har egne samtykkebaserte lister).

**Prosess:**

1. Mykstart: opprett KSU IT-Forum, legg inn utvalgte historiske møter.
2. Første møte publiseres på MøtOpp og på Meetup med teksten «Påmelding skjer på motopp.no». Melding til alle Meetup-medlemmer med lenke (`source=meetup`).
3. Overgangsperiode (~3 møter): påmelding kun på MøtOpp; QR-kode vises på hvert møte.
4. Avvikling: siste melding på Meetup, gruppen settes i dvale eller avsluttes.

## 12. Feilhåndtering

- Ugyldig/utløpt lenke → vennlig side med «Send meg en ny lenke».
- Brukerrettede feilmeldinger på norsk: hva skjedde + hva gjør jeg. Aldri rå exceptions.
- Webhook med ugyldig signatur → 401 + logg.
- Cron-endepunkt uten gyldig hemmelighet → 401.
- Feil fanges i Sentry; cron overvåkes med Sentry cron-monitor.

## 13. Sikkerhet

- RLS på alle tabeller; arrangører ser kun egne forum, medlemmer kun egne data.
- Service role-nøkkel kun på server.
- Turnstile + rate limiting på offentlige skjemaer.
- Tiptap-innhold saneres på server.
- HMAC-hemmeligheter med `kid` for rotasjon.

## 14. Testing

- **Enhet (Vitest):** token-signering/verifisering/utløp, `renderEmailHtml`/`renderWebHtml`, kontrastvalidering, utvelgelse av påminnelser (vindu + idempotens), sletting/anonymisering.
- **RLS (pgTAP):** arrangør i forum A får ikke lese/skrive i forum B; medlem ser kun egne data; anonyme ser kun publiserte møter/forum.
- **E2E (Playwright, mot lokal Supabase + Mailpit):** påmelding med dobbel opt-in, RSVP via e-postlenke (bekreftelsesside), publiser + send invitasjon, avmelding, slett profil.
- **E-postmaler:** snapshot-tester + manuell sjekk i Gmail og Outlook før lansering.

## 15. Miljøer og drift

- **Lokalt:** Supabase CLI (`supabase start`), Mailpit.
- **Staging:** eget Supabase Free-prosjekt (Free gir to aktive prosjekter), `staging.motopp.no`, e-post begrenset til en liste med tillatte mottakere.
- **Produksjon:** Supabase Free (EU) + Cloudflare Workers.
- Migreringer i `supabase/migrations`, aldri manuelle skjemaendringer.
- **Eksplisitte grants:** nye Supabase-prosjekter (etter mai 2026) krever eksplisitte Postgres-grants for PostgREST/Data API-tilgang. Alle migreringer som oppretter tabeller gir nødvendige grants til `anon`/`authenticated`/`service_role` eksplisitt, i tillegg til RLS-policyer.
- **Pause-beskyttelse:** Supabase Free pauser prosjekter med for lite databaseaktivitet over en uke. Den timevise Cloudflare Cron-jobben holder prosjektet aktivt (se §6). Staging pauses gjerne; det er akseptabelt.
- **CI (GitHub Actions):** lint, typesjekk, enhet, pgTAP, E2E, deploy (preview per PR, prod fra `main`).
- **Backup:** Supabase Free har ikke nedlastbare backups. Nattlig `pg_dump` til Cloudflare R2 via GitHub Action er derfor den primære backupen (R2 gratis opp til 10 GB). Restore-prosedyre dokumenteres og testes én gang før lansering.
- **Estimert kostnad (v1):** Supabase Free (0) + Scaleway TEM (~0–1 kr/mnd) + Cloudflare Free (0) + domener (~400 kr/år) ≈ **35 kr/mnd**.
- **Oppgraderingssti:** Supabase Pro (~25 USD/mnd, ingen pausing, bedre backups) når flere forum deler kostnaden. Priser må verifiseres ved beslutning.

## 16. Utbyggingsrekkefølge (overordnet)

0. Avklaring: verifiser Scaleway TEM sine leveransehendelser (bounce/klage → webhook) og SMTP for Supabase Auth. Konkluder leverandørvalg.
1. Prosjektoppsett, Supabase-skjema og RLS med tester.
2. Auth (magic link), profiler, forum/medlemskap, dobbel opt-in.
3. Møter: CRUD, Tiptap, web-rendering, møteside, `.ics`.
4. E-post: `EmailSender`, maler, invitasjon, signerte lenker, RSVP, avmelding, webhooks.
5. Påminnelser (cron), avlysning.
6. Temaer og forum-innstillinger.
7. GDPR: eksport, sletting/anonymisering, personvernside.
8. Overgangsverktøy: bli-med, QR, historiske møter, CSV-import, statistikk.
9. Drift: CI/CD, Sentry, backup, staging → produksjon.

Detaljert plan lages i egen implementasjonsplan.
