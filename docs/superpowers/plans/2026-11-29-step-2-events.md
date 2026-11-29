# Step 2: Meetings (read-only) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The forum page lists upcoming and past meetings; each meeting has a page with time, place and rich-text description, a `.ics` download, and each forum has a subscribable `calendar.ics`.

**Architecture:** New `events` table (spec §4) with RLS and column grants. Three shared, pure modules: Oslo date formatting, Tiptap-JSON rendering (`renderWebHtml`, `toPlainText`; whitelist, no HTML passthrough) and an RFC 5545 builder (`buildIcs`). Slices: `view-forum` (extended with meeting lists), `view-event` (page + per-meeting `.ics`), `calendar-feed` (forum feed). Mixed-case URLs are normalised once, in `hooks.server.ts`.

**Tech Stack:** As step 1 (SvelteKit 3.4, Supabase CLI 3.x experimental stack, supabase-js, Vitest, Playwright, pgTAP). No new runtime dependencies.

**Spec:** [../specs/2026-11-25-motopp-design.md](../specs/2026-11-25-motopp-design.md) §4 `events` and attendee count, §6 `/[forum]`, `/[forum]/[event]`, `/[forum]/calendar.ics`, §7 rich text. Roadmap step 2: [2026-11-28-motopp-veikart.md](2026-11-28-motopp-veikart.md).

## Global Constraints

- Branch `step-2-events`; commits as `kjetil.klaussen@gmail.com`; push as bulldetektor; English code, Norwegian bokmål UI copy.
- Vertical slices: routes import one slice (+ `#shared`); shared code only when two or more slices use it.
- Migration: RLS on, `revoke all` then explicit column grants, pgTAP tests; `pnpm db:types` after schema changes.
- `events` columns exactly as spec §4: `id`, `forum_id`, `slug`, `title`, `starts_at`, `ends_at`, `venue_name`, `venue_address`, `map_url`, `description_json`, `status` (`draft` | `published` | `cancelled`), `is_historical`, `manual_attendee_count`, `invitation_sent_at`, `reminder_sent_at`, `created_at`; unique (`forum_id`, `slug`).
- Rich text: allowed nodes/marks exactly spec §7 — paragraph, heading (H2–H3), bold, italic, link, bullet/ordered list, image, blockquote, horizontal rule. Anything else is dropped (its text kept where it has any). Never render stored HTML.
- All times stored as `timestamptz`; displayed in `Europe/Oslo`; `.ics` uses UTC (`…Z`).
- Attendee count in step 2: only `manual_attendee_count` for historical meetings (RSVP counts arrive in step 6).

## Review Focus

1. **Daylight saving time:** a meeting at 18:00 Oslo time shows «18:00» in both January and July, and its `.ics` has the right UTC instant (17:00Z / 16:00Z) → unit tests (Task 2, Task 3).
2. **Hostile rich text:** `<script>` in text, `javascript:`/`data:` links and image URLs, unknown node types and extra attributes never reach the HTML → unit tests (Task 2).
3. **Calendar clients choking:** Norwegian characters, commas/semicolons/newlines and long titles produce valid `.ics` (escaping, CRLF, folding at 75 octets without splitting a UTF-8 character) → unit tests (Task 3).
4. **Drafts leaking:** a draft never appears in lists, its URL gives 404, and it is not in the feed; cancelled meetings show «Avlyst» and `STATUS:CANCELLED` → pgTAP (Task 1) + e2e (Tasks 4–6).
5. **Wrong forum in URL:** `/testforum/<ksuitf-meeting>` gives 404; same meeting slug in two forums both work; meeting in an inactive forum is invisible → pgTAP + e2e (Tasks 1, 5).

---

## File structure

| File                                                                                                                                                             | Responsibility                                                    |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| `supabase/migrations/<ts>_create_events.sql`                                                                                                                     | Table, constraints, RLS, grants                                   |
| `supabase/seed.sql`                                                                                                                                              | + local meetings (relative dates)                                 |
| `supabase/tests/events.test.sql`                                                                                                                                 | pgTAP                                                             |
| `src/shared/format/oslo-time.ts` (+ test)                                                                                                                        | `formatDate`, `formatTimeRange` in Europe/Oslo                    |
| `src/shared/rich-text/render.ts` (+ test)                                                                                                                        | `renderWebHtml`, `toPlainText`, `RichTextDoc` type                |
| `src/shared/ics/build-ics.ts` (+ test)                                                                                                                           | `buildIcs`                                                        |
| `src/hooks.server.ts`                                                                                                                                            | + lowercase-path 308 redirect (keeps query string)                |
| `src/features/view-forum/*`                                                                                                                                      | + `loadForumPage` with upcoming/past meetings, `EventList.svelte` |
| `src/features/view-event/*`                                                                                                                                      | `loadEvent`, `EventPage.svelte`, `eventIcs`                       |
| `src/features/calendar-feed/*`                                                                                                                                   | `loadCalendarFeed`                                                |
| `src/routes/[forum]/[event]/+page.server.ts`, `+page.svelte`, `src/routes/[forum]/[event]/calendar.ics/+server.ts`, `src/routes/[forum]/calendar.ics/+server.ts` | Thin routes                                                       |

---

### Task 1: `events` table, seed, pgTAP

**Interfaces:**

- Produces: table `public.events`; regenerated `database.types.ts`.
- Local seed (consumed by e2e), dates relative to `now()` so tests never go stale:
  - `ksuitf` / `julemote` «Julemøte med lynforedrag», published, starts `date_trunc('day', now()) + interval '14 days 17 hours'` (UTC), ends +2h30m, venue «Kristiansund bibliotek», address «Kaibakken 1, 6509 Kristiansund», `map_url` `https://www.openstreetmap.org/?mlat=63.11&mlon=7.73`, description: H2 «Program», bullet list with 2 items (one **bold**), paragraph with a link to `https://example.org`.
  - `ksuitf` / `var-2026` «Vårmøte 2026», published, `is_historical`, `manual_attendee_count` 42, starts 200 days ago.
  - `ksuitf` / `avlyst-mote` «Avlyst møte», `cancelled`, starts in 30 days.
  - `ksuitf` / `utkast` «Hemmelig utkast», `draft`, starts in 20 days.
  - `testforum` / `julemote` «Testforumets julemøte», published, starts in 10 days (same slug as ksuitf's).
  - `arkivert` / `gammelt` «Møte i arkivert forum», published, starts in 5 days.

- [ ] **Step 1:** `git switch -c step-2-events`. Write `supabase/tests/events.test.sql` first (same structure as `forums.test.sql`):
  - as `anon`: `results_eq('select f.slug || ''/'' || e.slug from public.events e join public.forums f on f.id = e.forum_id order by 1', array['ksuitf/avlyst-mote','ksuitf/julemote','ksuitf/var-2026','testforum/julemote'])` (no draft, no inactive forum);
  - as `anon`: `throws_ok` 42501 for `select invitation_sent_at`, `select reminder_sent_at`, `insert`, `update`, `delete`;
  - as owner: `throws_ok` 23514 for `ends_at <= starts_at`, status `'archived'`, `manual_attendee_count = -1`, `map_url = 'javascript:alert(1)'`, slugs `'Julemøte'`, `'bli-med'`, `'calendar'`, `'a b'`; `throws_ok` 23505 for a duplicate (`forum_id`, `slug`); `throws_ok` 23503 for an unknown `forum_id`; `lives_ok` for `map_url` null.
- [ ] **Step 2:** `pnpm db:reset && pnpm db:test` → FAIL.
- [ ] **Step 3: Migration `create_events`:**
  - `forum_id uuid not null references public.forums(id) on delete cascade`; `slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and slug not in ('bli-med','calendar','admin'))`; `unique (forum_id, slug)`; `title text not null check (btrim(title) <> '')`; `starts_at`, `ends_at timestamptz not null`, `check (ends_at > starts_at)`; `venue_name text not null default ''`; `venue_address text not null default ''`; `map_url text check (map_url ~ '^https?://')`; `description_json jsonb not null default '{"type":"doc","content":[]}'`; `status text not null default 'draft' check (status in ('draft','published','cancelled'))`; `is_historical boolean not null default false`; `manual_attendee_count int check (manual_attendee_count >= 0)`; `invitation_sent_at`, `reminder_sent_at timestamptz`; `created_at timestamptz not null default now()`; index on (`forum_id`, `starts_at`).
  - RLS; policy `"Published meetings of active forums are public"` `for select to anon, authenticated using (status in ('published','cancelled') and exists (select 1 from public.forums f where f.id = forum_id and f.is_active))`.
  - `revoke all … from anon, authenticated;` `grant select (id, forum_id, slug, title, starts_at, ends_at, venue_name, venue_address, map_url, description_json, status, is_historical, manual_attendee_count, created_at) on public.events to anon, authenticated;` `grant select, insert, update, delete … to service_role;`
- [ ] **Step 4:** Seed rows in `seed.sql` (insert … select forum id by slug). `pnpm db:reset && pnpm db:test` → PASS; break-check (policy `using (true)` → test fails); `pnpm db:types`. Commit `feat(db): events table with RLS, column grants and pgTAP tests`.

### Task 2: Shared Oslo time formatting and rich text

**Interfaces (produced):**

- `formatDate(iso: string): string` → e.g. `'torsdag 15. januar 2026'`; `formatTimeRange(startIso: string, endIso: string): string` → `'18:00–20:30'` (en dash). Both use `Intl.DateTimeFormat('nb-NO', { timeZone: 'Europe/Oslo', … }).formatToParts` and assemble the string themselves (ICU differences between Node and workerd must not change output).
- `type RichTextNode = { type: string; attrs?: Record<string, unknown>; content?: RichTextNode[]; text?: string; marks?: { type: string; attrs?: Record<string, unknown> }[] }`; `type RichTextDoc = RichTextNode & { type: 'doc' }`.
- `renderWebHtml(doc: unknown): string` — walks the JSON; output tags: `p`, `h2`, `h3` (heading level 1 → h2, 4+ → h3), `strong`, `em`, `a href rel="noopener noreferrer"`, `ul`, `ol`, `li`, `img src alt loading="lazy"`, `blockquote`, `hr`. Text HTML-escaped; links only `http:`, `https:`, `mailto:` (else text without link); images only `https:`/`http:` (else dropped); unknown nodes → children rendered, unknown marks ignored; non-object input → `''`. (`theme` parameter from spec §7 is omitted until step 10; ruling.)
- `toPlainText(doc: unknown): string` — block nodes separated by blank line, list items prefixed `- ` (ordered: `1. `), `hr` → `---`, images → alt text.

- [ ] **Step 1: Tests** (`oslo-time.test.ts`, `render.test.ts`):
  - `formatDate('2026-01-15T17:00:00Z')` → `'torsdag 15. januar 2026'`; `formatTimeRange('2026-01-15T17:00:00Z','2026-01-15T19:30:00Z')` → `'18:00–20:30'`; `formatTimeRange('2026-07-16T16:00:00Z','2026-07-16T18:00:00Z')` → `'18:00–20:00'`; a meeting crossing midnight Oslo time still formats times only.
  - `renderWebHtml` for the seed description → exact expected HTML string; text `<script>alert(1)</script>` → `&lt;script&gt;alert(1)&lt;/script&gt;`; link `javascript:alert(1)` → plain text, no `<a`; image `data:…` → nothing; heading level 1 → `<h2>`; node `{type:'iframe', attrs:{src:'…'}}` → no `iframe`; attribute `onclick` on a paragraph → not in output; `renderWebHtml(null)` and `renderWebHtml('x')` → `''`.
  - `toPlainText` for the seed description → exact expected string.
- [ ] **Step 2:** `pnpm test` → FAIL. **Step 3:** implement. **Step 4:** PASS, lint, check. Commit `feat(shared): Oslo time formatting and safe rich-text rendering`.

### Task 3: Shared `.ics` builder

**Interfaces (produced):**

- `type IcsEvent = { uid: string; title: string; startsAt: string; endsAt: string; location: string; url: string; description: string; cancelled: boolean }`
- `buildIcs(calendarName: string, events: IcsEvent[], generatedAt: Date): string` — `BEGIN:VCALENDAR`, `VERSION:2.0`, `PRODID:-//MotOpp//NO`, `CALSCALE:GREGORIAN`, `METHOD:PUBLISH`, `X-WR-CALNAME`, then one `VEVENT` per event with `UID`, `DTSTAMP` (= `generatedAt` in UTC basic format; callers pass `new Date()`, tests a fixed date), `DTSTART`/`DTEND` (`YYYYMMDDTHHMMSSZ`), `SUMMARY`, `LOCATION`, `URL`, `DESCRIPTION`, `STATUS:CONFIRMED|CANCELLED`. Lines joined with `\r\n`, file ends with `\r\n`. Text escaping: `\` → `\\`, `;` → `\;`, `,` → `\,`, newline → `\n`. Folding: lines longer than 75 octets continue on the next line prefixed with one space; never split a UTF-8 multibyte sequence.

- [ ] **Step 1: Tests** (`build-ics.test.ts`): starts/ends in winter and summer → `DTSTART:20260115T170000Z` / `DTSTART:20260716T160000Z`; `SUMMARY:Julemøte\, mat og prat\; velkommen` for title `Julemøte, mat og prat; velkommen`; description with newline → `\n`; every line ≤ 75 octets (`Buffer.byteLength`) and unfolding (`replace(/\r\n /g, '')`) restores the original line, including a 200-character title full of `æøå`; every line ends with CRLF; cancelled → `STATUS:CANCELLED`; empty event list → valid calendar with no `VEVENT`.
- [ ] **Step 2–4:** FAIL → implement → PASS. Commit `feat(shared): RFC 5545 calendar builder`.

### Task 4: Forum page lists meetings; central lowercase redirect

**Interfaces:**

- `type EventSummary = { slug: string; title: string; startsAt: string; endsAt: string; venueName: string; status: 'published' | 'cancelled'; isHistorical: boolean; attendeeCount: number | null }`.
- `loadForumPage(db: Db, slug: string, now: Date): Promise<{ forum: ForumDetails; upcoming: EventSummary[]; past: EventSummary[] } | null>` replaces `loadForum` in the route. Upcoming = `ends_at >= now`, ascending; past = `ends_at < now`, descending. `attendeeCount` = `manual_attendee_count` when `is_historical`, else `null`. Two queries (forum, then its events); errors thrown with code/message as in step 1.
- `hooks.server.ts`: if `url.pathname !== url.pathname.toLowerCase()` and the path does not start with `/_app/` → `redirect(308, lowercasePath + url.search)`; remove the per-route redirect from `[forum]/+page.server.ts`.

- [ ] **Step 1: Tests.** Unit: `loadForumPage` splits a stubbed list by `now` and maps `attendeeCount` (historical 42 → 42, non-historical → null). e2e (`view-forum.e2e.ts`, extend): `/ksuitf` section «Kommende møter» lists «Julemøte med lynforedrag» then «Avlyst møte» (with «Avlyst» badge), not «Hemmelig utkast»; section «Tidligere møter» lists «Vårmøte 2026» with «42 deltakere»; each title links to `/ksuitf/<slug>`; empty state copy «Ingen kommende møter.»; `/KSUITF?kilde=qr` → 308, final URL `/ksuitf?kilde=qr`; assert the 308 status explicitly.
- [ ] **Step 2–4:** FAIL → implement (`EventList.svelte`: date via `formatDate`, time via `formatTimeRange`, venue) → PASS + screenshot 375/1280. Commit `feat(view-forum): upcoming and past meetings on the forum page`.

### Task 5: `view-event` slice: meeting page and `.ics`

**Interfaces:**

- `type EventDetails = EventSummary & { id: string; forumSlug: string; forumName: string; venueAddress: string; mapUrl: string | null; descriptionHtml: string; descriptionText: string }`.
- `loadEvent(db: Db, forumSlug: string, eventSlug: string): Promise<EventDetails | null>` — one query joining the forum (`forums!inner(slug, name)`, filtered on both slugs); `descriptionHtml = renderWebHtml(description_json)`, `descriptionText = toPlainText(…)`.
- `eventIcs(event: EventDetails, siteUrl: string): string` — `buildIcs(forumName, [one event])` with `uid: \`${id}@motopp\``, `url: \`${siteUrl}/${forumSlug}/${slug}\``, location `venueName, venueAddress`.
- Routes: `[forum]/[event]/+page.server.ts` (404 when null), `+page.svelte`; `[forum]/[event]/calendar.ics/+server.ts` → `text/calendar; charset=utf-8`, `Content-Disposition: attachment; filename="<event-slug>.ics"`, 404 when null. `siteUrl` from `PUBLIC_SITE_URL` (`$app/env/public`).

- [ ] **Step 1: Tests.** Unit: `eventIcs` produces `UID:<id>@motopp` and the absolute URL. e2e (`view-event.e2e.ts`): `/ksuitf/julemote` → title «Julemøte med lynforedrag · KSU IT-Forum», h1, date, a time matching `/d{2}:d{2}–d{2}:d{2}/`, venue and address, link «Vis kart» to the map URL, description `h2` «Program» and a list; link «Legg til i kalender» → `/ksuitf/julemote/calendar.ics`, which returns 200, `text/calendar`, body contains `SUMMARY:Julemøte med lynforedrag`; `/testforum/julemote` shows «Testforumets julemøte»; 404 with «Fant ikke siden» for `/ksuitf/utkast`, `/testforum/var-2026`, `/arkivert/gammelt`, `/ksuitf/finnes-ikke`, and `/ksuitf/utkast/calendar.ics`; `/ksuitf/avlyst-mote` shows «Avlyst» prominently; `/ksuitf/var-2026` shows «42 deltakere»; no horizontal scroll at 375 px.
- [ ] **Step 2–4:** FAIL → implement → PASS + screenshot. Commit `feat(view-event): meeting page with calendar download`.

### Task 6: `calendar-feed` slice: `/[forum]/calendar.ics`

**Interfaces:**

- `loadCalendarFeed(db: Db, forumSlug: string, siteUrl: string): Promise<string | null>` — forum name + all its visible meetings (published and cancelled, past and future), ordered by `starts_at`, rendered with `buildIcs(\`${forumName} (MøtOpp)\`, …)`using the same`uid`/`url`scheme as Task 5.`null` when the forum is unknown/inactive.
- Route `[forum]/calendar.ics/+server.ts`: `text/calendar; charset=utf-8`, `Cache-Control: public, max-age=900`, inline (no attachment). Forum page gets a link «Abonner på kalenderen» to it.

- [ ] **Step 1: Tests.** Unit: same UID scheme as `eventIcs` for one event. e2e (`calendar-feed.e2e.ts`): `/ksuitf/calendar.ics` → 200, content type, exactly 3 `BEGIN:VEVENT` (julemote, var-2026, avlyst-mote), contains `STATUS:CANCELLED`, does not contain «Hemmelig utkast»; `/arkivert/calendar.ics` and `/finnes-ikke/calendar.ics` → 404; forum page link «Abonner på kalenderen» → `/ksuitf/calendar.ics`.
- [ ] **Step 2–4:** FAIL → implement → PASS. Full local run (`pnpm db:reset && pnpm db:test && pnpm lint && pnpm check && pnpm test && pnpm test:e2e`). Commit `feat(calendar-feed): subscribable calendar per forum`. Push; open PR; CI green; final review.
