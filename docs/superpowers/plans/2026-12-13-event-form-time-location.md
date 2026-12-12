# Meeting form: time, location and directions — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The meeting form gets a generated web address, date + 24-hour start + duration, split address fields (street, postal code, town, venue name) with the town filled from the postal code, and «Slik finner du fram»; the meeting page and calendar files show them.

**Architecture:** One migration adds `venue_postal_code`, `venue_city`, `directions`, backfills split addresses and extends the `sequence` trigger. `shared/event-form` parses the new fields and picks slugs; the three admin slices stop taking a slug from the form. Public slices (`view-event`, `calendar-feed`) read and render the new columns.

**Tech Stack:** As step 5. Browser-only call to Kartverket's open address API for the town.

**Spec:** [../specs/2026-12-13-event-form-time-location-design.md](../specs/2026-12-13-event-form-time-location-design.md) (approved 2026-12-12).

## Global Constraints

- Branch `event-form-time-location` (exists; spec is its first commit). Signed commits, private gmail identity; push as bulldetektor. English code, Norwegian bokmål UI.
- Labels verbatim: «Dato», «Start», «Varighet», «Gateadresse», «Postnummer», «Poststed», «Lokasjon», «Kartlenke», «Slik finner du fram». Field order in the form: Tittel, Dato/Start/Varighet, Gateadresse, Postnummer + Poststed, Lokasjon, Kartlenke, Slik finner du fram, then cover/description/count as today.
- Start list: `00:00`–`23:45`, 15-minute steps, values `HH:MM`, 24-hour text. Duration list: 30…480 minutes in 30-minute steps; labels «30 min», «1 time», «1,5 timer», «2 timer», … «8 timer».
- Postal code: empty or exactly 4 digits; error «Postnummeret må ha fire siffer.». Directions: max 1000 characters, error «Teksten kan ha høyst 1000 tegn.». Missing date «Velg dato.», missing start «Velg starttidspunkt.», missing/invalid duration «Velg varighet.».
- Slug: `slugify(title)`, empty → `mote`; reserved `admin|join|calendar` or taken in the forum → `-2`, `-3`, …; max 60 chars (cut the base, keep the suffix). Regenerated on save only while `published_at is null` and the title changed. Never sent once published.
- Town lookup URL: `https://ws.geonorge.no/adresser/v1/sok?postnummer=NNNN&treffPerSide=1`, read `adresser[0].poststed`; failure/no hit does nothing.
- ICS `LOCATION` = non-empty of [venue name, street, `postal code + ' ' + town` trimmed] joined by `, `. `DESCRIPTION` appends `Slik finner du fram: <directions>` after the description when set.
- Admin e2e live in seed forum `e2e-admin` (never in `ksuitf`).

## Review Focus

1. **Existing meeting with an odd start or length** (18:10, or 3 h 20 min, or 26 h) opened and saved unchanged → keeps its exact times → unit test in Task 2 (`formValuesOf` + option lists) and parse round-trip.
2. **Two meetings with the same title in one forum** (and a race on save) → second gets `-2`, never a 500 → unit tests in Task 3.
3. **Title edited after publish** → slug unchanged, public link still works → unit test in Task 3, e2e in Task 4.
4. **Town lookup unavailable or offline** → form still usable, town typed by hand, no console error → component guards in Task 4 (e2e blocks the API route and types the town).
5. **Legacy one-line addresses** («Kaibakken 1, 6509 Kristiansund», «Storgata 5», «») → split only when they match, otherwise untouched → pgTAP in Task 1.

---

### Task 1: Database — new columns, backfill, trigger, seed

**Files:**

- Create: `supabase/migrations/<timestamp>_event_location_fields.sql`, `supabase/tests/event_location_fields.test.sql`
- Modify: `supabase/seed.sql` (split addresses, a sample `directions`), `src/shared/supabase/database.types.ts` (`pnpm db:types`)

**Interfaces:**

- Produces (SQL): columns `venue_postal_code text not null default '' check (venue_postal_code ~ '^([0-9]{4})?$')`, `venue_city text not null default ''`, `directions text not null default '' check (char_length(directions) <= 1000)`; select granted to `anon, authenticated`; insert and update granted to `authenticated`.
- Produces: `public.venue_address_parts(addr text, out street text, out postal_code text, out city text)` — `immutable`, `set search_path = ''`; returns the three parts when `addr ~ '^(.*), ([0-9]{4}) (.+)$'`, else `(addr, '', '')`; execute revoked from `public, anon, authenticated`. The migration's backfill uses it: `update events set venue_address = p.street, venue_postal_code = p.postal_code, venue_city = p.city from … where venue_postal_code = '' and venue_address ~ '…'`.
- Produces: `events_admin_rules` re-created (`create or replace`) with `venue_postal_code, venue_city, directions` added to the `sequence` distinct-from tuple; everything else unchanged.

- [ ] **Step 1: Failing pgTAP**: `venue_address_parts('Kaibakken 1, 6509 Kristiansund')` → `('Kaibakken 1','6509','Kristiansund')`; `'Storgata 5'` → `('Storgata 5','','')`; `''` → `('','','')`; `'Gate 1, 650 By'` → unchanged; postal code `'12345'` insert → check violation; directions of 1001 chars → check violation; organizer (seed `arrangor@e2e-admin.test`) can insert/update the three columns; anon can select them; a published meeting's `venue_city` change bumps `sequence`.
- [ ] **Step 2: Run** `pnpm db:reset && pnpm db:test` → new file FAILS.
- [ ] **Step 3: Migration + seed** per Interfaces. Seed: every event gets split fields (e.g. `'Kaibakken 1', '6509', 'Kristiansund'`); one ksuitf meeting gets `directions = 'Inngang fra Kaibakken. Møterommet er i 2. etasje.'`. Existing pgTAP/e2e that assert seed venue text: update.
- [ ] **Step 4: Run** `pnpm db:reset && pnpm db:test` → PASS; `pnpm db:types`; `pnpm check`.
- [ ] **Step 5: Commit** `feat(db): postal code, town and directions for meetings`.

### Task 2: Form model — time, duration, address fields

**Files:**

- Modify: `src/shared/event-form/{types.ts,parse-event-form.ts,parse-event-form.test.ts,event-columns.ts}`, `src/features/edit-event/{form-values.ts,form-values.test.ts,read-event-form.server.ts,read-event-form.server.test.ts,admin-event-row.ts,types.ts}`
- Create: `src/shared/event-form/time-options.ts`, `src/shared/event-form/time-options.test.ts`

**Interfaces:**

- Consumes: Task 1 columns; `osloLocalToIso`, `isoToOsloLocal` (`src/shared/format/oslo-time.ts`).
- Produces:
  - `EventFormValues`: drop `slug, starts_at, ends_at`; add `date` (`YYYY-MM-DD`), `start_time` (`HH:MM`), `duration` (minutes as string), `venue_postal_code`, `venue_city`, `directions`.
  - `EventInput`: drop `slug`; add `venuePostalCode: string`, `venueCity: string`, `directions: string` (`startsAt`/`endsAt` stay, computed).
  - `EventFormErrors` keys: drop `slug`, `startsAt`, `endsAt`; add `date`, `startTime`, `duration`, `venuePostalCode`, `directions` (keep `form` etc.). DST-gap message goes on `startTime`; past-mode «Et tidligere møte må ha startet.» goes on `date`.
  - `eventColumns(input)` also writes `venue_postal_code, venue_city, directions`.
  - `startTimeOptions(current?: string): string[]` — the 96 quarter-hour values, plus `current` inserted in order when it isn't one of them.
  - `durationOptions(currentMinutes?: number): { value: string; label: string }[]` — 30…480 step 30, plus `currentMinutes` (any positive integer) inserted in order when missing; labels per Global Constraints, others as «3 t 20 min» / «26 timer».
  - `formValuesOf(event: AdminEvent)` fills `date`, `start_time` (Oslo local), `duration` (whole minutes between start and end) and the new venue fields. `AdminEvent` gains `venuePostalCode`, `venueCity`, `directions`.
- [ ] **Step 1: Failing tests.**
  - `time-options`: 96 entries, first `00:00`, last `23:45`, none contains `AM`/`PM`; `startTimeOptions('18:10')` has 97 entries with `18:10` between `18:00` and `18:15`; `durationOptions()` labels `['30 min','1 time','1,5 timer','2 timer',…,'8 timer']`; `durationOptions(200)` contains `{ value: '200', label: '3 t 20 min' }` in order; `durationOptions(1560)` ends with «26 timer».
  - `parseEventForm`: `date '2026-01-15', start_time '18:00', duration '150'` → `startsAt 2026-01-15T17:00:00.000Z`, `endsAt 2026-01-15T19:30:00.000Z`; missing date/start/duration → the Global Constraints messages; `duration '0'`, `'-30'`, `'abc'` → «Velg varighet.»; `duration '200'` accepted (odd lengths round-trip); DST gap `2027-03-28` + `02:30` → `startTime` error; postal code `'651'`/`'65170'`/`'abcd'` → «Postnummeret må ha fire siffer.», `''` ok; directions 1001 chars → «Teksten kan ha høyst 1000 tegn.»; past mode with a future date → `date: 'Et tidligere møte må ha startet.'`; no `slug` key in input.
  - `formValuesOf` round-trip: an event 18:10–21:30 → `start_time '18:10'`, `duration '200'`; parsing those values gives the same `startsAt`/`endsAt`.
- [ ] **Step 2: Run** `pnpm test src/shared/event-form src/features/edit-event` → FAIL. **Step 3: Implement.** Other compile errors from the removed `slug` (save functions, routes, components) get the minimal change to compile; the slug behaviour itself is Task 3, the UI Task 4 — until then `createEvent`/`createHistoricalEvent` may use `slugify(input.title)`.
- [ ] **Step 4: Run** `pnpm lint && pnpm check && pnpm test` → PASS. **Commit** `feat(event-form): date, start, duration and split address fields`.

### Task 3: Generated slugs

**Files:**

- Create: `src/shared/event-form/pick-slug.ts`, `pick-slug.test.ts`, `src/shared/event-form/pick-slug.server.ts`, `pick-slug.server.test.ts`
- Modify: `src/features/edit-event/save-event.server.ts` (+ test), `src/features/record-historical-event/record.server.ts` (+ test)

**Interfaces:**

- Consumes: `slugify` (`src/shared/event-form/slugify.ts`), `eventDbError`.
- Produces:
  - `freeSlug(title: string, taken: ReadonlySet<string>): string` (pure) — base `slugify(title) || 'mote'`; candidate `base`, then `base-2`, `base-3`, …; skip reserved and `taken`; each candidate ≤ 60 chars by cutting the base (no trailing `-`) before adding the suffix.
  - `pickSlug(db: Db, forumId: string, title: string, excludeId?: string): Promise<string>` — loads the forum's slugs (`select slug from events where forum_id = … [and id <> excludeId]`, RLS shows organizers all their meetings), returns `freeSlug`.
  - `createEvent` / `createHistoricalEvent`: slug from `pickSlug`; on `23505` retry once with a fresh `pickSlug`, then return the mapped error.
  - `updateEvent`: when `current.publishedAt === null` and `input.title !== current.title` → `patch.slug = await pickSlug(db, forumId, input.title, current.id)` (same single retry); otherwise never send `slug`.

- [ ] **Step 1: Failing tests.** `freeSlug('Julemøte', ∅)` → `julemote`; with `{'julemote'}` → `julemote-2`; with `{'julemote','julemote-2'}` → `julemote-3`; `freeSlug('!!!', ∅)` → `mote`; `freeSlug('Admin', ∅)` → `admin-2`; `freeSlug('Join', ∅)` → `join-2`; 80-char title with base taken → ≤ 60 chars ending `-2`, no `--`. `updateEvent`: draft with changed title sends the new slug; draft with same title sends none; published (publishedAt set) with changed title sends none. `createEvent`: first insert `23505`, second ok → one retry, returns ok; two `23505` → slug error message from `eventDbError`.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** `pnpm lint && pnpm check && pnpm test` → PASS. **Commit** `feat(event-form): generate meeting web addresses`.

### Task 4: Form UI and admin e2e

**Files:**

- Modify: `src/shared/event-form/EventForm.svelte`, `src/features/edit-event/EditEventPage.svelte`, `src/routes/admin/[forum]/events/[id]/+page.server.ts` (public URL for the read-only link), admin e2e: `src/features/{edit-event,publish-event,record-historical-event}/*.e2e.ts`
- Create: `src/shared/event-form/postal-town.ts` (+ test)

**Interfaces:**

- Consumes: Task 2 values/options, Task 3 slug behaviour.
- Produces:
  - `lookupTown(postalCode: string, fetchFn?: typeof fetch): Promise<string | null>` — `null` unless `postalCode` is 4 digits and the response has a non-empty `adresser[0].poststed`; never throws (network/JSON errors → `null`); 3 s timeout via `AbortSignal.timeout(3000)`.
  - `EventForm` renders the fields in the Global Constraints order: `date` (`type="date"`), `start_time` (`<select>` from `startTimeOptions(values.start_time)`), `duration` (`<select>` from `durationOptions(Number(values.duration) || undefined)`, default `120` for a new meeting), `venue_address`, `venue_postal_code` (`inputmode="numeric" maxlength="4"`) + `venue_city`, `venue_name` (label «Lokasjon», hint «Valgfritt, f.eks. Kristiansund bibliotek»), `map_url`, `directions` (`<textarea rows="3" maxlength="1000">`). No slug field anywhere. On postal code input with 4 digits, fills `venue_city` via `lookupTown` only if the town is empty or was set by a previous lookup.
  - Edit page, once published: read-only line «Nettadresse» with a link to `/<forum>/<slug>` (text e.g. `motopp.no/ksuitf/julemote`, built from `PUBLIC_SITE_URL`). Before publish: «Nettadressen lages fra tittelen når møtet publiseres.»
- [ ] **Step 1: Failing unit test** for `lookupTown`: `'6517'` with a fake fetch returning `{ adresser: [{ poststed: 'KRISTIANSUND N' }] }` → `'Kristiansund N'` (Kartverket sends upper case; title-case each word, but `i` and `og` stay lower case: `'MO I RANA'` → `'Mo i Rana'`); `'651'` → `null` without calling fetch; fetch rejects → `null`; `{ adresser: [] }` → `null`.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement** `lookupTown`, the form and the edit-page line.
- [ ] **Step 4: e2e** (all in `e2e-admin`, using the existing storageState): update the three admin e2e files to the new fields (no slug field; read the public path from the «Nettadresse» link after publishing, or from the overview link); new test in `edit-event.e2e.ts`: the slug field is gone (`getByLabel('Adresse', { exact: true })` count 0); `Start` options contain `19:00` and no option text matches `/AM|PM/`; block `ws.geonorge.no` with `page.route(…, r => r.abort())`, type postal code `6517` and town `Kristiansund` by hand, street, Lokasjon «Kontali Analyse», directions «Inngang fra baksiden.» → save → reload shows the same values; a second test lets the lookup through with a mocked response (`page.route` fulfilling `{ adresser: [{ poststed: 'KRISTIANSUND N' }] }`) → town field becomes «Kristiansund N». `publish-event.e2e.ts`: editing the title after publish keeps the «Nettadresse» unchanged.
- [ ] **Step 5: Run** full gate (lint, check, test, db:test, test:e2e) → PASS. **Commit** `feat(event-form): date, start and duration pickers, split address and directions`.

### Task 5: Meeting page and calendar files

**Files:**

- Modify: `src/features/view-event/{load-event.server.ts,types.ts,EventPage.svelte,event-ics.ts,event-ics.test.ts}`, `src/features/calendar-feed/{load-calendar-feed.server.ts,feed-ics.ts,feed-ics.test.ts}`, `src/features/view-event/view-event.e2e.ts`
- Create: `src/shared/ics/location.ts` (+ test) if both slices need the same joining (shared, not slice-to-slice)

**Interfaces:**

- Produces: `EventDetails` gains `venuePostalCode`, `venueCity`, `directions`; `icsLocation(e: { venueName: string; venueAddress: string; venuePostalCode: string; venueCity: string }): string` per Global Constraints.
- [ ] **Step 1: Failing tests.** `icsLocation` with all four → `Kristiansund bibliotek, Kaibakken 1, 6509 Kristiansund`; only street + town → `Kaibakken 1, Kristiansund`; all empty → `''`. `eventIcs`/`feedIcs` with directions → DESCRIPTION contains `Slik finner du fram: Inngang fra Kaibakken.` (escaped per RFC 5545); without → no such text.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement**; `EventPage` «Sted» block shows Lokasjon, street, `postal code town`, map link; then heading «Slik finner du fram» and the text with `white-space: pre-line` (text, never `{@html}`).
- [ ] **Step 4: e2e** `view-event.e2e.ts`: the seeded ksuitf meeting with directions shows «6509 Kristiansund» and «Inngang fra Kaibakken.»; its `.ics` contains `LOCATION:Kristiansund bibliotek\, Kaibakken 1\, 6509 Kristiansund`.
- [ ] **Step 5: Run** full gate → PASS. **Commit** `feat(view-event): show postal code, town and directions`.
