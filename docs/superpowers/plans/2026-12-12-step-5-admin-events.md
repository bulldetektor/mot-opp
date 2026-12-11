# Step 5: Admin: meetings — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Organizers of a forum create, edit (Tiptap, cover image), publish/unpublish, delete and back-fill meetings at `/admin/[forum]`, and record actual turnout; the database alone guarantees they can only touch their own forum.

**Architecture:** Approach A from the design: RLS policies on `events` and `storage.objects` driven by `public.is_forum_organizer(forum_id)`, column grants, and one trigger for the rules a policy can't express. Admin routes write with `locals.db` (the user's session). Shared form pieces (`shared/event-form`) are used by three thin slices: `edit-event` (create/update/delete/list/load), `publish-event` (publish/unpublish), `record-historical-event` (create a past meeting). Public loaders filter `status` explicitly because organizers' sessions can now read drafts.

**Tech Stack:** As step 4, plus Tiptap (`@tiptap/core`, `@tiptap/starter-kit`, `@tiptap/pm`; link extension per the installed major's StarterKit) and Supabase Storage (public bucket `event-covers`).

**Spec:** [../specs/2026-12-12-step-5-admin-events-design.md](../specs/2026-12-12-step-5-admin-events-design.md) (approved 2026-12-12). Parent spec §4 (attendee count rule, updated), §6 admin, §7, §13, §14: [../specs/2026-11-25-motopp-design.md](../specs/2026-11-25-motopp-design.md).

## Global Constraints

- Branch `step-5-admin-events` (exists; the design doc is its first commit). Commits as the user's private gmail identity, signed; push as bulldetektor (`GH_TOKEN=$(gh auth token --user bulldetektor)`). English code, Norwegian bokmål UI.
- URLs English: `/admin/[forum]`, `/admin/[forum]/events/new`, `/admin/[forum]/events/new?past`, `/admin/[forum]/events/[id]`.
- No service-role key in the request path. Every admin read/write goes through `locals.db`.
- Anyone who is not organizer/owner of the forum (anon, member, organizer of another forum, unknown forum) gets **404** on every `/admin/[forum]/**` page and action. Admin pages send `cache-control: private, no-store` (`locals.setHeadersOnce`).
- Form times are Europe/Oslo local (`<input type="datetime-local">`), stored as UTC `timestamptz`.
- Cover: JPEG/PNG/WebP, max 5 MB (5 242 880 bytes), alt text required when a cover is set; client downscales to max 1600 px wide, never upscales; soft notice under 800 px: «Bildet er lite og kan se uskarpt ut på store skjermer». Object path `<forum_id>/<event_id>/<uuid>.<ext>` in bucket `event-covers`.
- Rich text allowed set (spec §7 minus images): `doc, paragraph, heading(level 2|3), text, bold, italic, link(href http/https/mailto), bulletList, orderedList, listItem, blockquote, horizontalRule, hardBreak`. Max depth `MAX_RICH_TEXT_DEPTH = 20`; max size 100 000 characters of JSON.
- Attendee count rule: `manual_attendee_count` when set, else RSVP count (step 6; until then `null`).
- Event slug: `^[a-z0-9]+(-[a-z0-9]+)*$`, not `admin|join|calendar`, max 60 chars, unique per forum; locked once `published_at` is set.
- Seed (local/CI only): organizer `arrangor@ksuitf.test` (role `organizer` in `ksuitf`), organizer `arrangor@testforum.test` (role `organizer` in `testforum`).

## Review Focus

1. **An organizer views public pages while having drafts** → drafts never appear on `/[forum]`, the meeting page, `calendar.ics` or the per-meeting `.ics` → explicit status filters + e2e in Task 2 and Task 7.
2. **DST edges in the form** (`2027-03-28T02:30` doesn't exist in Oslo; `2026-10-25T02:30` happens twice) → non-existent time is a validation error «Tidspunktet finnes ikke (sommertid)», ambiguous resolves to the first occurrence (+02:00) → unit tests in Task 4.
3. **Tampered requests** (description JSON with `<script>`/`javascript:` links/`image` nodes/50 levels deep/200 KB; a `.jpg` that is really text; an `id` of another forum's meeting in the URL) → sanitised or rejected with a message, never stored raw, never 500, other forum's meeting 404 → unit tests in Task 3/4, pgTAP in Task 1, e2e in Task 5.
4. **Database refusals surfacing as 500** (slug taken, slug change after publish via a stale form, unpublish of a historical meeting, delete of a once-published meeting) → mapped to Norwegian messages → unit test of the error mapper in Task 4.
5. **Direct Supabase calls with an organizer's own session** (insert into forum B, update `invitation_sent_at`, upload to `event-covers/<forum B id>/…`) → refused → pgTAP in Task 1.

---

### Task 1: Database — organizer rules, new columns, cover bucket, seed organizers

**Files:**

- Create: `supabase/migrations/<timestamp>_admin_events.sql` (`pnpm supabase migration new admin_events`)
- Create: `supabase/tests/events_admin.test.sql`
- Modify: `supabase/seed.sql`, `package.json` (`db:start` must no longer exclude `storage`), `supabase/config.jsonc` (only if the storage section needs it locally), `src/shared/supabase/database.types.ts` (`pnpm db:types`)

**Interfaces:**

- Produces (SQL):
  - `events` columns: `cover_image_path text`, `cover_image_alt text`, `published_at timestamptz`, `updated_at timestamptz not null default now()`, `sequence int not null default 0`; check `cover_image_path is null or btrim(coalesce(cover_image_alt,'')) <> ''`.
  - `public.is_forum_organizer(p_forum_id uuid) returns boolean` — `language sql stable security definer set search_path = ''`; true iff a `forum_memberships` row for `auth.uid()` in that forum has `role in ('organizer','owner')` (status ignored). `execute` to `authenticated` only.
  - RLS on `events` for `authenticated`: select/insert/update using/with check `is_forum_organizer(forum_id)`; delete using `is_forum_organizer(forum_id) and (published_at is null or is_historical)`.
  - Grants to `authenticated`: select adds `cover_image_path, cover_image_alt, updated_at, sequence, published_at`; insert on `id, forum_id, slug, title, starts_at, ends_at, venue_name, venue_address, map_url, description_json, status, is_historical, manual_attendee_count, cover_image_path, cover_image_alt`; update on the same minus `id, forum_id, is_historical`; delete. `anon` select adds `cover_image_path, cover_image_alt, updated_at, sequence`.
  - Trigger `events_admin_rules` `before insert or update`:
    - sets `published_at = now()` when `new.status = 'published' and new.published_at is null` (insert and update);
    - raises `'slug is locked'` (errcode `P0001`) on `new.slug <> old.slug and old.published_at is not null`;
    - raises `'cancel not allowed'` when `current_user in ('authenticated','anon')` and `new.status = 'cancelled'` and (insert or `old.status <> 'cancelled'`);
    - raises `'unpublish not allowed'` when `old.status = 'published' and new.status = 'draft'` and (`old.invitation_sent_at is not null` or `old.is_historical`);
    - on update: `new.updated_at = now()`; `new.sequence = old.sequence + 1` when `old.published_at is not null` (or the row becomes published) and any of `title, starts_at, ends_at, venue_name, venue_address, map_url, description_json, status` is distinct.
  - Bucket `event-covers` (`insert into storage.buckets … on conflict do nothing`): `public = true`, `file_size_limit = 5242880`, `allowed_mime_types = '{image/jpeg,image/png,image/webp}'`.
  - Policies on `storage.objects` for `authenticated` (insert, update, delete; select needed for update/delete through the API): `bucket_id = 'event-covers' and public.is_forum_organizer(public.cover_forum_id(name))`, where `public.cover_forum_id(name text) returns uuid` (immutable, `set search_path = ''`) returns the first path segment as uuid, or null when it isn't a uuid (no cast error).
- Produces (seed): the two organizer users with `auth.users` + `auth.identities` rows (so the real magic-link flow signs them in), profiles (via the existing trigger), memberships `status='subscribed'`, `source='signup'`, roles as in Global Constraints.

- [ ] **Step 1: Write failing pgTAP tests** in `events_admin.test.sql` (act as seed users via `set local role authenticated` + `request.jwt.claims`, like `forum_memberships.test.sql`):
  - ksuitf organizer: inserts a draft into ksuitf → ok, `published_at` null; selects it back; anon and a member (insert a member row for a fresh user as superuser) don't see it.
  - Same organizer: insert into testforum → `42501`/RLS violation; update/delete a testforum meeting → 0 rows affected; select testforum drafts → none.
  - Update `invitation_sent_at`, `published_at`, `forum_id`, `is_historical` → `42501`.
  - Publish draft → `published_at` set; change slug → throws `slug is locked`; unpublish → ok; change slug again → still throws.
  - `status = 'cancelled'` as organizer → throws `cancel not allowed`.
  - Insert historical (`status='published', is_historical=true, manual_attendee_count=12`, past dates) → ok; unpublish → throws `unpublish not allowed`; delete → ok.
  - Delete a once-published ordinary meeting → 0 rows; delete a never-published draft → 1 row.
  - `sequence` 0 → title change on published row → 1, `updated_at` advanced; change on a never-published draft → stays 0.
  - Cover with path and blank alt → check violation.
  - Storage as ksuitf organizer: insert object `event-covers/<ksuitf id>/x/y.webp` → ok; `event-covers/<testforum id>/x/y.webp` → refused; `event-covers/not-a-uuid/y.webp` → refused without cast error; anon insert → refused.
  - `is_forum_organizer` for a member → false; for anon → false.
- [ ] **Step 2: Run** `pnpm db:stop && pnpm db:start && pnpm db:test` → new file FAILS. (Restart picks up `db:start` without `storage` in `--exclude`.)
- [ ] **Step 3: Write the migration and seed** per the Interfaces block. In seed, `auth.users` rows need `instance_id = '00000000-0000-0000-0000-000000000000'`, `aud`/`role = 'authenticated'`, `email_confirmed_at = now()`, `raw_app_meta_data = '{"provider":"email","providers":["email"]}'`, `raw_user_meta_data = '{"name":"Arrangør KSU"}'` (resp. «Arrangør Test»), and `''` (not null) for `confirmation_token, recovery_token, email_change_token_new, email_change`; GoTrue fails on nulls there.
- [ ] **Step 4: Run** `pnpm db:reset && pnpm db:test` → all files pass (existing `events.test.sql` and `forum_memberships.test.sql` too; adjust their counts only if seed rows legitimately change them). `pnpm db:types`.
- [ ] **Step 5: Commit** `feat(db): organizer rules for meetings and the cover bucket`.

### Task 2: Public side — explicit visibility, turnout rule, cover, calendar revisions

**Files:**

- Create: `src/shared/storage/cover-url.ts`, `src/shared/storage/cover-url.test.ts`
- Modify: `src/features/view-forum/{load-forum.server.ts,split-events.ts,split-events.test.ts,load-forum.server.test.ts}`, `src/features/view-event/{load-event.server.ts,types.ts,EventPage.svelte,event-ics.ts,event-ics.test.ts}`, `src/features/calendar-feed/{load-calendar-feed.server.ts,feed-ics.ts,feed-ics.test.ts}`, `src/shared/ics/{build-ics.ts,build-ics.test.ts}`, `src/routes/[forum]/[event]/+page.server.ts`, `src/routes/[forum]/[event]/calendar.ics/+server.ts`

**Interfaces:**

- Consumes: Task 1 columns.
- Produces:
  - `COVER_BUCKET = 'event-covers'`; `coverImageUrl(supabaseUrl: string, path: string): string` → `${supabaseUrl}/storage/v1/object/public/event-covers/${path}` (each path segment `encodeURIComponent`-ed).
  - `IcsEvent` gains `sequence: number; lastModified: string` → lines `SEQUENCE:<n>` and `LAST-MODIFIED:<utc>` after `DTSTAMP`.
  - `loadEvent(db: Db, forumSlug: string, eventSlug: string, supabaseUrl: string): Promise<EventDetails | null>`; `EventDetails` gains `cover: { url: string; alt: string } | null`, `sequence: number`, `updatedAt: string`.
  - `attendeeCount` everywhere = `manual_attendee_count ?? null` (comment: RSVP fallback arrives in step 6).

- [ ] **Step 1: Failing tests.**
  - `splitEvents`: a non-historical past row with `manual_attendee_count: 37` → `attendeeCount: 37`; with `null` → `null`.
  - `buildIcs`: contains `\r\nSEQUENCE:3\r\n` and `\r\nLAST-MODIFIED:20261212T101500Z\r\n` for `sequence: 3, lastModified: '2026-12-12T10:15:00Z'`.
  - `coverImageUrl('http://127.0.0.1:54321', 'f/e/a b.webp')` → `http://127.0.0.1:54321/storage/v1/object/public/event-covers/f/e/a%20b.webp`.
  - `load-forum.server.test.ts`: the fake db asserts the events embed is filtered with `.in('events.status', ['published','cancelled'])`.
- [ ] **Step 2: Run** `pnpm test src/features/view-forum src/features/view-event src/features/calendar-feed src/shared` → FAIL.
- [ ] **Step 3: Implement.** Add `status in ('published','cancelled')` to all three loaders (`loadForumPage`, `loadEvent`, `loadCalendarFeed`; embedded filters use `referencedTable`/`events.status`). Select the new columns. Routes pass `SUPABASE_URL` from `$app/env/private` to `loadEvent`. `EventPage` shows the cover above the title area: `<img src alt class="mx-auto w-auto max-w-full">` (never stretched past natural width).
- [ ] **Step 4: Run** full suite (covers and turnout on real pages are exercised by the e2e in Tasks 6–7; here the existing view-forum/view-event/calendar-feed e2e must still pass) (`pnpm lint && pnpm check && pnpm test && pnpm test:e2e`) → PASS. **Commit** `feat(events): explicit public visibility, turnout and calendar revisions`.

### Task 3: Rich text — sanitiser and renderer leftovers

**Files:**

- Create: `src/shared/rich-text/sanitize.ts`, `src/shared/rich-text/sanitize.test.ts`
- Modify: `src/shared/rich-text/render.ts`, `src/shared/rich-text/render.test.ts`

**Interfaces:**

- Produces:
  - `MAX_RICH_TEXT_DEPTH = 20` (exported from `render.ts`).
  - `sanitizeRichText(input: unknown): RichTextNode` — always returns a `doc`; non-doc input → empty doc.
  - `parseRichTextField(raw: string): { ok: true; doc: RichTextNode } | { ok: false; error: string }` — `''` → ok empty doc; raw longer than 100 000 chars → `«Beskrivelsen er for lang.»`; invalid JSON → `«Beskrivelsen kunne ikke leses. Last siden på nytt og prøv igjen.»`.

- [ ] **Step 1: Failing tests.**
  - sanitize: keeps the allowed set unchanged (round-trip a doc using every allowed type); `heading` level 1 → level 2, level 4 → level 3; link `javascript:alert(1)` → mark removed, text kept; unknown attrs dropped (`{type:'paragraph', attrs:{onclick:'x'}}` → no attrs); `image` node removed; unknown node `{type:'codeBlock', content:[text 'x']}` → its children kept in a `paragraph`; `strike`/`code` marks removed; nesting deeper than 20 → deeper content dropped; non-string `text` → node dropped; `orderedList` keeps integer `start` ≥ 1 only.
  - render: `hardBreak` → `<br>`; a doc nested 50 levels deep renders without throwing and outputs nothing below depth 20; `toPlainText` of a bullet list item with two paragraphs → `- first\n  second`; nested bullet list inside an item → indented `  - child`; `hardBreak` → `\n`.
- [ ] **Step 2: Run** `pnpm test src/shared/rich-text` → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(rich-text): server sanitiser, hard breaks and depth cap`.

### Task 4: Event form model (`shared/event-form`) and Oslo time input

**Files:**

- Create: `src/shared/event-form/{types.ts,slugify.ts,slugify.test.ts,parse-event-form.ts,parse-event-form.test.ts,db-errors.ts,db-errors.test.ts,cover-file.ts,cover-file.test.ts}`
- Modify: `src/shared/format/oslo-time.ts`, `src/shared/format/oslo-time.test.ts`

**Interfaces:**

- Consumes: `parseRichTextField` (Task 3).
- Produces:
  - `osloLocalToIso(value: string): string | null` (`'2026-01-15T18:00'` → `'2026-01-15T17:00:00.000Z'`; non-existent local time or bad format → `null`; ambiguous → first occurrence) and `isoToOsloLocal(iso: string): string` (inverse, `YYYY-MM-DDTHH:mm`).
  - `slugify(title: string): string` — lowercase; `æ→ae, ø→o, å→a`; other diacritics stripped (NFD); runs of non `[a-z0-9]` → `-`; trimmed of `-`; cut to 60 chars without trailing `-`.
  - `type EventFormMode = 'event' | 'past'`.
  - `type EventInput = { title: string; slug: string; startsAt: string; endsAt: string; venueName: string; venueAddress: string; mapUrl: string | null; description: RichTextNode; coverAlt: string; removeCover: boolean; attendeeCount: number | null }`.
  - `type EventFormErrors = Partial<Record<'title'|'slug'|'startsAt'|'endsAt'|'mapUrl'|'description'|'cover'|'coverAlt'|'attendeeCount'|'form', string>>`.
  - `type EventFormValues` = the raw string fields for re-rendering the form after a failure.
  - `parseEventForm(form: FormData, opts: { mode: EventFormMode; now: Date; hasCover: boolean }): { ok: true; input: EventInput; cover: File | null } | { ok: false; errors: EventFormErrors; values: EventFormValues }`. Field names: `title, slug, starts_at, ends_at, venue_name, venue_address, map_url, description, cover (file), cover_alt, remove_cover ('yes'), attendee_count`.
  - `checkCoverFile(file: File): Promise<{ ok: true; ext: 'jpg'|'png'|'webp'; contentType: string } | { ok: false; error: string }>` — by magic bytes, size ≤ 5 242 880; empty file (size 0) = no cover chosen.
  - `eventDbError(error: { code?: string; message?: string }): EventFormErrors | null` — `23505` → `{ slug: 'Adressen er allerede i bruk i dette forumet.' }`; message `slug is locked` → `{ slug: 'Adressen kan ikke endres etter at møtet er publisert.' }`; `unpublish not allowed` → `{ form: 'Dette møtet kan ikke gjøres om til utkast.' }`; `cancel not allowed` → `{ form: 'Avlysning kommer senere.' }`; anything else → `null` (caller throws → 500).
  - `EventForm.svelte`, `RichTextEditor.svelte`, `CoverField.svelte` arrive in Task 5 (same folder).

- [ ] **Step 1: Failing tests.**
  - `osloLocalToIso`: winter `2026-01-15T18:00` → `17:00Z`; summer `2026-06-15T18:00` → `16:00Z`; `2027-03-28T02:30` → `null`; `2026-10-25T02:30` → `2026-10-25T00:30:00.000Z`; `'15.01.2026 18:00'` → `null`; `isoToOsloLocal` round-trips the winter and summer cases.
  - `slugify('Sikkerhet i skyen – del 2!')` → `'sikkerhet-i-skyen-del-2'`; `'Årsmøte på Bærum'` → `'arsmote-pa-baerum'`; `'Café Zürich'` → `'cafe-zurich'`; 100-char title → ≤ 60 chars, no trailing `-`; `'!!!'` → `''`.
  - `parseEventForm` (`mode: 'event'`): empty title → `title: 'Skriv en tittel.'`; slug `''` → `slug: 'Skriv en adresse.'`; slug `'Admin'`/`'admin'` → `slug: 'Denne adressen er reservert.'`; slug `'a--b'` → `slug: 'Bruk små bokstaver, tall og bindestrek.'`; missing start → `startsAt: 'Velg starttidspunkt.'`; end ≤ start → `endsAt: 'Slutt må være etter start.'`; DST gap → `startsAt: 'Tidspunktet finnes ikke (sommertid).'`; `map_url 'ftp://x'` → `mapUrl: 'Kartlenken må starte med http:// eller https://.'`; cover chosen and alt blank → `coverAlt: 'Beskriv bildet kort.'`; `hasCover: true`, no new file, alt blank, not removing → same `coverAlt` error; `attendee_count` set while `now` < start → `attendeeCount: 'Oppmøte kan registreres når møtet har startet.'`; `'-1'`/`'2.5'`/`'x'` → `attendeeCount: 'Skriv et helt tall (0 eller mer).'`; empty → `null`. Valid → trimmed strings, UTC ISO times, sanitised description.
  - `parseEventForm` (`mode: 'past'`): start ≥ now → `startsAt: 'Et tidligere møte må ha startet.'`; empty count → `attendeeCount: 'Skriv hvor mange som kom.'`.
  - `checkCoverFile`: PNG/JPEG/WebP magic bytes → ok with ext; text bytes named `x.jpg` → `'Bildet må være JPEG, PNG eller WebP.'`; 5 242 881 bytes → `'Bildet kan være høyst 5 MB.'`.
  - `eventDbError` cases as listed.
- [ ] **Step 2: Run** `pnpm test src/shared/event-form src/shared/format` → FAIL. **Step 3: Implement** (for `osloLocalToIso`: guess UTC from the wall time, compute the Oslo offset at that instant with `Intl.DateTimeFormat` parts, adjust, recompute once; accept only if formatting the result back in Oslo yields the input; try both offsets +01:00/+02:00 and take the earliest match for the ambiguous hour). **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(event-form): parse and validate the meeting form`.

### Task 5: `edit-event` — admin area, create/edit/delete with editor and cover

**Files:**

- Create: `src/shared/admin/organizer.server.ts` (+ `.test.ts`)
- Create: `src/shared/event-form/{EventForm.svelte,RichTextEditor.svelte,CoverField.svelte,downscale.ts,store-cover.server.ts,store-cover.server.test.ts}`
- Create: `src/features/edit-event/{index.ts,index.server.ts,types.ts,list-admin-events.server.ts,list-admin-events.server.test.ts,load-admin-event.server.ts,save-event.server.ts,save-event.server.test.ts,delete-event.server.ts,AdminOverview.svelte,EditEventPage.svelte,edit-event.e2e.ts}`
- Create: `src/routes/admin/[forum]/{+layout.server.ts,+page.server.ts,+page.svelte}`, `src/routes/admin/[forum]/events/new/{+page.server.ts,+page.svelte}`, `src/routes/admin/[forum]/events/[id]/{+page.server.ts,+page.svelte}`
- Modify: `package.json` (Tiptap deps), `src/features/follow-forum/{list-forums.server.ts,list-forums.server.test.ts,types.ts,ForumSwitches.svelte}` (admin link on `/me`)

**Interfaces:**

- Consumes: Task 1 rules, `coverImageUrl`/`COVER_BUCKET` (Task 2), `parseEventForm`, `checkCoverFile`, `eventDbError`, `isoToOsloLocal`, `slugify` (Task 4), `MAX_RICH_TEXT_DEPTH` (Task 3).
- Produces:
  - `loadOrganizerForum(db: Db, userId: string | null, slug: string): Promise<{ id: string; slug: string; name: string } | null>` — forum visible to the caller (RLS: active forums) and own membership role `organizer|owner`; else `null`. (Inactive forums therefore 404 in admin — accepted; the SQL helper itself ignores `is_active`.)
  - `storeCover(db: Db, forumId: string, eventId: string, file: File, ext: string, contentType: string): Promise<string>` → object path; `removeCover(db: Db, path: string): Promise<void>` (logs, never throws).
  - `AdminEvent = { id: string; slug: string; title: string; startsAt: string; endsAt: string; status: 'draft'|'published'|'cancelled'; isHistorical: boolean; attendeeCount: number | null; publishedAt: string | null; venueName: string; venueAddress: string; mapUrl: string | null; description: RichTextNode; coverPath: string | null; coverAlt: string }`.
  - `listAdminEvents(db: Db, forumId: string, now: Date): Promise<{ upcoming: AdminEvent[]; past: AdminEvent[] }>` (same split as `splitEvents`).
  - `loadAdminEvent(db: Db, forumId: string, id: string): Promise<AdminEvent | null>` (`null` also for a non-uuid `id`).
  - `createEvent(db: Db, forumId: string, input: EventInput, cover: CoverUpload | null): Promise<{ ok: true; id: string } | { ok: false; errors: EventFormErrors }>` — id `crypto.randomUUID()`, status `draft`; uploads cover first, removes it again if the insert fails. `CoverUpload = { file: File; ext: string; contentType: string }`.
  - `updateEvent(db: Db, forumId: string, current: AdminEvent, input: EventInput, cover: CoverUpload | null): Promise<{ ok: true } | { ok: false; errors: EventFormErrors }>` — new cover → upload, update row, then remove old object; `removeCover` → set null, remove object. `slug` sent only when it changed.
  - `deleteEvent(db: Db, current: AdminEvent): Promise<boolean>` — row then cover object; `false` when RLS refuses (0 rows).
  - `EventForm.svelte` props `{ mode: EventFormMode; values: EventFormValues; errors: EventFormErrors; slugLocked: boolean; coverUrl: string | null; children?: Snippet }` (snippet = the action buttons). Slug auto-fills from title via `slugify` while not locked and not edited by hand.
  - `RichTextEditor.svelte` props `{ name: string; value: string }` (JSON string) — writes `JSON.stringify(editor.getJSON())` to a hidden input on every update; toolbar buttons with Norwegian `aria-label`s: Fet, Kursiv, Overskrift 2, Overskrift 3, Punktliste, Nummerert liste, Sitat, Skillelinje, Lenke (prompt for URL; empty removes). StarterKit configured to the allowed set (headings `[2,3]`; disable code, codeBlock, strike, underline and anything else outside the set; link `openOnClick: false`, protocols http/https/mailto). Mount in `onMount` (no SSR).
  - `CoverField.svelte` — file input `name="cover"` accept `image/jpeg,image/png,image/webp`, alt input `cover_alt`, «Fjern bildet» checkbox `remove_cover` when a cover exists, preview, the < 800 px notice; on change runs `downscale(file, 1600): Promise<File>` (canvas; keeps the file when width ≤ 1600; WebP 0.85, falls back to JPEG when the browser returns another type) and replaces the input's files via `DataTransfer`.
  - `ForumFollowing` gains `canAdmin: boolean`; `ForumSwitches` shows link «Administrer» → `/admin/{slug}` when true.

- [ ] **Step 1: Failing unit tests** (fake `Db` like existing `*.server.test.ts`): `loadOrganizerForum` (null user / member / unknown forum → null; organizer → forum); `listAdminEvents` split and mapping; `createEvent` sends no `published_at`/`status` other than `draft`, maps `23505` to the slug error, removes the uploaded cover when insert fails; `updateEvent` omits `slug` when unchanged, removes the old object after a successful cover replace and not after a failed update; `storeCover` path shape `<forumId>/<eventId>/<uuid>.<ext>`; `listForumsWithFollowing` sets `canAdmin` from role.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement** the server modules and `pnpm add -D @tiptap/core @tiptap/starter-kit @tiptap/pm` (plus the link extension if the installed StarterKit doesn't include it).
- [ ] **Step 4: Routes.**
  - `admin/[forum]/+layout.server.ts`: `loadOrganizerForum(locals.db, locals.user?.id ?? null, params.forum)`; null → `error(404)`; `setHeadersOnce` no-store; returns `{ forum }`. Every action re-checks the same guard (layouts don't guard actions).
  - Overview page: `AdminOverview` — heading «Møter i {forum}», buttons «Nytt møte» (`/admin/{slug}/events/new`) and «Registrer tidligere møte» (`…/new?past`); sections «Kommende» and «Tidligere», rows with date (`formatDate`), title, status label (Utkast/Publisert/Avlyst), count or «–» in «Tidligere», link «Rediger».
  - `events/new` (mode from `url.searchParams.has('past')`; the `past` save path is Task 7 — here `?past` may 404 until then): load empty values; default action → guard → `parseEventForm` → `checkCoverFile` → `createEvent` → `redirect(303, /admin/{slug}/events/{id})`; failures `fail(400, { errors, values })`. Button «Lagre utkast».
  - `events/[id]`: load `loadAdminEvent` (null → 404) with `values` from the row (`isoToOsloLocal`), `coverUrl`, `slugLocked = publishedAt !== null`. Actions `save` (→ `updateEvent`, return `{ saved: true }` → «Lagret»), `delete` (→ `deleteEvent`, redirect to overview; button «Slett møtet» shown only when `publishedAt === null || isHistorical`, with `confirm('Slette møtet for godt?')`). Field «Faktisk oppmøte» shown when the meeting has started. Publish buttons: Task 6.
  - `/me`: «Administrer» link via `ForumSwitches`.
- [ ] **Step 5: e2e** `edit-event.e2e.ts` (sign in seed organizer `arrangor@ksuitf.test` with `signIn`; slugs made unique per run, e.g. `e2e-${Date.now()}`):
  - anon → `/admin/ksuitf` 404; fresh member (signed in via `signIn` with `freshAddress`) → 404; `arrangor@testforum.test` → `/admin/ksuitf` 404 and `/admin/ksuitf/events/<id of a ksuitf draft>` 404.
  - Organizer: `/me` shows «Administrer» for KSU IT-Forum → overview; «Nytt møte» → fill title «E2E-møte», check slug auto-filled, times, type in editor, bold some text, upload `src/shared/testing/fixtures/cover.png` (create, 2000×1000) with alt → «Lagre utkast» → edit page shows the cover preview; listed as «Utkast»; `/ksuitf` does not list it; its public URL 404s.
  - End before start → «Slutt må være etter start.» and the typed values are kept.
  - Delete the draft → gone from overview.
- [ ] **Step 6: Run** full suite → PASS. **Step 7: Commit** `feat(edit-event): admin area to create and edit meetings`.

### Task 6: `publish-event` — publish and unpublish

**Files:**

- Create: `src/features/publish-event/{index.server.ts,publish.server.ts,publish.server.test.ts,publish-event.e2e.ts}`
- Modify: `src/routes/admin/[forum]/events/[id]/+page.server.ts`, `src/features/edit-event/EditEventPage.svelte` (buttons via the `EventForm` snippet)

**Interfaces:**

- Consumes: `eventDbError` (Task 4). The route (not the slice — slices never import each other) composes `loadAdminEvent`/`updateEvent` from `edit-event` with this slice.
- Produces: `publishEvent(db: Db, id: string): Promise<{ ok: true } | { ok: false; errors: EventFormErrors }>`; `unpublishEvent(db: Db, id: string): Promise<…same>` — single-column status updates; 0 rows → `{ form: 'Møtet finnes ikke lenger.' }`; trigger errors via `eventDbError`.

- [ ] **Step 1: Failing unit tests**: publish sends only `{ status: 'published' }` filtered by id; unpublish maps `unpublish not allowed` to its message; 0 rows → the «finnes ikke» error.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.**
- [ ] **Step 4: Route.** Action `publish`: guard → parse + `updateEvent` (the form is saved first) → `publishEvent` → `{ published: true }` («Publisert. Møtet vises nå på forumsiden.» with link). Action `unpublish` → `unpublishEvent` → «Møtet er nå et utkast.». Buttons: draft → «Lagre utkast», «Publiser»; published ordinary → «Lagre», «Gjør om til utkast»; historical → «Lagre» only. Slug field read-only with hint «Adressen er låst etter publisering.» when `slugLocked`.
- [ ] **Step 5: e2e** `publish-event.e2e.ts`: organizer creates a draft, «Publiser» → visible on `/ksuitf` (upcoming) and on its page with cover and description; its `calendar.ics` has `SEQUENCE:0`; edit title, «Lagre» → `.ics` has `SEQUENCE:1`; slug field read-only; «Gjør om til utkast» → gone from `/ksuitf` while the organizer is signed in (Review Focus 1), and from `/ksuitf/calendar.ics`.
- [ ] **Step 6: Run** full suite → PASS. **Step 7: Commit** `feat(publish-event): publish and unpublish meetings`.

### Task 7: `record-historical-event` — past meetings and actual turnout

**Files:**

- Create: `src/features/record-historical-event/{index.server.ts,record.server.ts,record.server.test.ts,record-historical-event.e2e.ts}`
- Modify: `src/routes/admin/[forum]/events/new/+page.server.ts` (+ `.svelte`), `src/routes/admin/[forum]/events/[id]/+page.server.ts`

**Interfaces:**

- Consumes: `parseEventForm` with `mode: 'past'`, `storeCover`/`removeCover`, `checkCoverFile` (shared, Tasks 4–5). Later edits of a historical meeting go through `edit-event`'s `updateEvent`, composed in the route.
- Produces: `createHistoricalEvent(db: Db, forumId: string, input: EventInput, cover: CoverUpload | null): Promise<{ ok: true; id: string } | { ok: false; errors: EventFormErrors }>` — inserts with `status: 'published', is_historical: true, manual_attendee_count: input.attendeeCount`.

- [ ] **Step 1: Failing unit test**: insert payload has `status: 'published'`, `is_historical: true`, the count; `23505` → slug error; cover cleaned up on failure.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.**
- [ ] **Step 4: Routes.** `events/new?past`: heading «Registrer tidligere møte», intro «Møtet publiseres med en gang og sender ingen e-post.», field «Antall deltakere» required, button «Lagre»; action uses `mode: 'past'` → `createHistoricalEvent`. `events/[id]` for a historical row: parse with `mode: 'past'`; the count field labelled «Antall deltakere». For ordinary meetings «Faktisk oppmøte» (Task 5 field) is saved through `updateEvent`.
- [ ] **Step 5: e2e** `record-historical-event.e2e.ts`: organizer registers a past meeting with count 41 → appears under «Tidligere møter» on `/ksuitf` with «41 deltakere»; a start in the future → «Et tidligere møte må ha startet.»; delete it → gone. Turnout on an ordinary meeting: create + publish a meeting with start 2 hours ago and end 1 hour from now (allowed: no past check in `event` mode), enter «Faktisk oppmøte» 23 → its page shows «23 deltakere».
- [ ] **Step 6: Run** full suite → PASS. **Step 7: Commit** `feat(record-historical-event): register past meetings and turnout`.

### Task 8: Docs and production checklist

**Files:**

- Create: `supabase/snippets/make-organizer.sql`
- Modify: `README.md`, `.wolf/deferred.md` (remove the step 2 items now done), `docs/superpowers/plans/2026-11-28-motopp-veikart.md` (step 5 row: «registrerer faktisk oppmøte»)

- [ ] **Step 1:** Snippet: `update public.forum_memberships m set role = 'organizer', updated_at = now() from public.profiles p, public.forums f where m.profile_id = p.id and m.forum_id = f.id and p.email = :'email' and f.slug = :'forum' returning …;` with a header comment: join the forum first, then run in the Supabase SQL editor replacing the two values.
- [ ] **Step 2:** README: «Admin» section (who gets access, first organizer via the snippet, seed organizers for local use, `db:start` now includes Storage); production checklist: run the migration (bucket is created by it), make the first organizer.
- [ ] **Step 3:** `pnpm lint` → PASS. **Commit** `docs: step 5 admin and first organizer`.
