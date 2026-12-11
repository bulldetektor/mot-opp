# Step 5 — Admin: meetings: design

- **Date:** 2026-12-12
- **Roadmap:** step 5, «Admin: møter» ([2026-11-28-motopp-veikart.md](../plans/2026-11-28-motopp-veikart.md))
- **Spec:** [2026-11-25-motopp-design.md](2026-11-25-motopp-design.md) §4 `events`, §6 «Administrasjon», §7, §13, §14
- **Builds on:** step 2 (`events`, renderer, `.ics`), step 4 (`forum_memberships.role`)

## Intent

MøtOpp replaces Meetup for forums like KSU IT-Forum. Today meetings exist only through seed SQL. Step 5 lets an
organizer of a forum manage that forum's meetings in the browser at `/admin/[forum]`: write a meeting with formatted
text and a cover image, keep it as a draft, publish it so it shows on `/[forum]`, and record past meetings with a
typed-in attendee count. The database itself must guarantee that an organizer can only touch their own forum.

## Goals

- **Admin overview** `/admin/[forum]`: upcoming and past meetings with status (Utkast / Publisert / Avlyst) and
  attendee count for past ones; buttons «Nytt møte» and «Registrer tidligere møte».
- **Meeting form** (new and edit): title, slug, start, end, venue name, venue address, map link, cover image with
  alt text, description in a Tiptap editor. «Lagre utkast» / «Lagre» and «Publiser».
- **Publish / unpublish:** publishing makes the meeting visible on `/[forum]`, the meeting page and the calendar
  feed. Unpublish returns it to draft; allowed only while `invitation_sent_at is null` (always true in this step).
- **Slug lock:** the slug is editable until the meeting is published the first time, then locked for good, so
  shared links keep working.
- **Delete draft:** a meeting that has never been published can be deleted (removes its cover image too).
- **Record a past meeting:** same form with a past date and a required attendee count; saved as published and
  `is_historical = true` in one step. Never sends e-mail (nothing does in this step).
- **Past meeting afterwards:** edited later in the same past-meeting form (count stays required and editable). It
  has no «Avpubliser» (a historical meeting is never a draft). It can be **deleted** — it never sent anything, and a
  mistyped one must be removable.
- **Actual turnout for any meeting:** once a meeting has started, its edit form shows «Faktisk oppmøte» (optional;
  required for historical meetings), stored in `manual_attendee_count`. Ordinary meetings keep
  `is_historical = false`.
- **Which count is shown (changes spec §4):** the typed-in count wins whenever it is set; otherwise the RSVP count
  (from step 6; until then nothing). Applies to the public «Tidligere møter» list on `/[forum]`, the meeting page,
  and the admin overview (which shows «–» when there is no count). Step 2's rule "count only for historical
  meetings" in `view-forum` (`split-events.ts`) and `view-event` changes accordingly.
- **Cover image:** optional, one per meeting, JPEG/PNG/WebP, max 5 MB, required alt text when present. In the
  browser the image is downscaled to max 1600 px wide before upload; smaller images are never upscaled. Under 800 px
  wide the form shows a soft notice «Bildet er lite og kan se uskarpt ut på store skjermer» (does not block). On the
  meeting page the cover is shown at the top of the content column, at most its natural width, centred.
- **Access:** only users with `role in ('organizer','owner')` in that forum reach `/admin/[forum]/**`. Everyone
  else (anon, members, organizers of another forum) gets **404**, so the area does not reveal itself.
- **Entry point:** `/me` shows «Administrer {forum}» next to forums where the user is organizer/owner.
- **Folded in from step 2's deferred list:** renderer depth cap, `hardBreak` → `<br>`, plain text of nested blocks,
  ICS `SEQUENCE` and `LAST-MODIFIED`.

## Non-goals (this step)

- **Images inside the description.** The editor offers no image button and the server sanitiser drops `image`
  nodes. The renderer keeps supporting them (seed data, possible later use).
- **E-mail of any kind:** preview, test mail, «Send invitasjon» (step 7), cancellation (step 9). Status
  `cancelled` cannot be set by organizers in this step.
- **Assigning roles in the UI** (step 12). The first organizer is made with SQL (see Constraints).
- **Attendee lists, RSVP counts** (step 6).
- **Forum settings, themes** (step 10).
- **Image cropping/editing, multiple images, galleries.**
- **Editing without JavaScript.** The form posts without JS, but the Tiptap editor and the client-side downscale
  need JS. This is an admin tool for a handful of people; acceptable.

## Anti-goals

- An organizer of forum A able to read drafts of, write to, or upload images for forum B — through any path
  (form action, direct Supabase call with their session, Storage API).
- Drafts leaking to the public: on `/[forum]`, the meeting page, `.ics`, or `calendar.ics` — **including when the
  viewer is an organizer**, because their session can now read drafts.
- Stored HTML or unsanitised Tiptap JSON. Only whitelisted JSON is stored; rendering still goes through the
  whitelist renderer.
- Changing a published meeting's URL.
- Using the service-role key in the request path.

## Constraints

- SvelteKit + Supabase stack as in earlier steps: `locals.db` is the per-request client with the user's session;
  RLS applies. No service-role key in the Worker.
- Vertical slices; slices never import each other; routes compose slices. URLs and query params in English, UI copy
  in Norwegian bokmål.
- All times in forms are entered and shown as **Europe/Oslo** local time and stored as `timestamptz` (correct
  across DST).
- Storage on hosted Supabase Free: one public bucket, created by migration so local and production match.
- **First organizer (production):** a committed SQL snippet in `supabase/snippets/` that sets `role = 'organizer'`
  for a given e-mail + forum slug on an existing membership; the person must have joined the forum first. README
  documents running it in the Supabase SQL editor.

## Approaches

- **A. Row-level security per table — chosen.** A helper `is_forum_organizer(forum_id)` drives RLS policies on
  `events` and on `storage.objects` for the cover bucket. Admin routes write with the user's own session, so the
  database refuses cross-forum writes. Column grants keep organizers off internal fields; a trigger enforces the
  rules a policy can't express (slug lock, no `cancelled`, unpublish only before invitations). Matches spec §13
  directly, standard Supabase, each rule testable in pgTAP.
- **B. `security definer` functions as the only write path** (`save_event`, `publish_event`, …), like step 4's
  `follow_forum`. Everything in one place, but much more SQL and a wide function signature to maintain; step 4
  needed it because members must not set their own role — organizers here may legitimately edit almost every
  field, so the wall buys little.
- **C. App checks the role, writes with the service-role key.** Rejected: bypasses all database rules; one route
  bug becomes a cross-forum write; contradicts §13.

The user picked **A**.

## Design

### Database (one migration)

- **`events` new columns:** `cover_image_path text` (object path in the bucket, null = no cover),
  `cover_image_alt text` (required non-blank when path is set: check constraint), `published_at timestamptz`
  (set the first time status becomes `published`; never cleared — drives the slug lock), `updated_at timestamptz
not null default now()`, `sequence int not null default 0` (ICS revision).
- **Public read grants** extended with `cover_image_path`, `cover_image_alt`, `updated_at`, `sequence`.
- **`public.is_forum_organizer(p_forum_id uuid) returns boolean`** — `security definer`, `stable`,
  `set search_path = ''`: true when `auth.uid()` has a membership in that forum with `role in ('organizer','owner')`.
  Membership `status` and `forums.is_active` are ignored (an organizer who stops receiving e-mail keeps admin
  access). The admin routes still 404 for an inactive forum, because forums RLS hides it — see Calls.
- **Event id is generated by the server** (`crypto.randomUUID()`) before insert, so the cover's object path can be
  built in the same request; hence `id` is in the insert grant. Uploads always go through the form action (session
  cookies are `httpOnly`, the browser never talks to Storage directly).
- **RLS on `events` (added, the public select policy stays):**
  - select: `is_forum_organizer(forum_id)` → organizers see all their forum's meetings including drafts.
  - insert: `with check is_forum_organizer(forum_id)`.
  - update: `using` and `with check` `is_forum_organizer(forum_id)`.
  - delete: `using is_forum_organizer(forum_id) and (published_at is null or is_historical)`.
- **Column grants to `authenticated`:** insert on `id, forum_id, slug, title, starts_at, ends_at, venue_name,
venue_address, map_url, description_json, status, is_historical, manual_attendee_count, cover_image_path,
cover_image_alt`; update on the same minus `forum_id`. Never `invitation_sent_at`, `reminder_sent_at`,
  `created_at`, `published_at`, `updated_at`, `sequence`. Select grant for authenticated additionally needs
  `published_at` (admin shows whether the slug is locked).
- **Trigger `before insert or update` on `events`** (runs for every role except where noted):
  - `published_at := now()` when status becomes `published` and `published_at is null`.
  - Reject slug change when `old.published_at is not null`.
  - Reject `status = 'cancelled'` being set by `authenticated` (step 9 will add its own path).
  - Reject leaving `published` when `invitation_sent_at is not null`.
  - On update: `updated_at := now()`; `sequence := old.sequence + 1` when any of title, times, venue, address, map
    link, description or status changed and the row is published (or was).
- **Storage bucket `event-covers`:** public read, `file_size_limit` 5 MB, `allowed_mime_types` JPEG/PNG/WebP.
  Object path `<forum_id>/<event_id>/<random>.<ext>`. Policies on `storage.objects` for `authenticated`: insert,
  update, delete when `bucket_id = 'event-covers'` and `is_forum_organizer(((storage.foldername(name))[1])::uuid)`
  (guard the cast for malformed names).
- **Reserved event slugs:** add `new` to the `events_slug_check` list only if the admin routes end up using slugs
  in URLs (they don't — see Routes); otherwise unchanged.

### Public side must filter explicitly

Because an organizer's session can now select drafts, every public loader (`view-forum`, `view-event`,
`calendar-feed`, the per-meeting `.ics`) adds `status in ('published','cancelled')` to its query instead of
relying on RLS. E2E covers it: an organizer with a draft views `/ksuitf` and does not see it.

### Routes

- `/admin/[forum]` — overview. `+layout.server.ts` for `/admin/[forum]` looks up the forum and the caller's role;
  not signed in, unknown forum or no organizer role → `error(404)`. The same check gates every action.
- `/admin/[forum]/events/new` — new meeting; `?past` switches to «Registrer tidligere møte» (past date, count).
- `/admin/[forum]/events/[id]` — edit by UUID (stable while the slug is still editable). Actions: `save`,
  `publish`, `unpublish`, `delete`.
- Uppercase forum slugs: same lowercase-redirect behaviour as `/[forum]`.

### Slices

- `edit-event` — form, validation, slugify (æ→ae, ø→o, å→a), Oslo time conversion, cover upload/replace/remove,
  delete draft, admin overview list, Tiptap editor component.
- `publish-event` — publish / unpublish actions and their rules surfaced as Norwegian messages.
- `record-historical-event` — past-meeting form variant (date must be in the past, count ≥ 0 required), saves as
  published + historical.
- Shared: `shared/rich-text/sanitize.ts` (server whitelist for Tiptap JSON, also used by the renderer's rules),
  an organizer guard used by the `/admin/[forum]` layout and actions (in `shared/`, since three slices and the route
  need it).

### Rich text

- **Editor:** Tiptap (`@tiptap/core`, `@tiptap/starter-kit`, `@tiptap/extension-link`) mounted in a Svelte 5
  component; output JSON goes into a hidden form field. Toolbar: fet, kursiv, H2, H3, punktliste, nummerliste,
  sitat, horisontal linje, lenke. StarterKit extensions outside spec §7 (code, code block, strike, H1/H4–6…) are
  disabled; `hardBreak` stays (Shift+Enter) and is rendered as `<br>`.
- **Server sanitiser** before every save: keep only whitelisted node and mark types and their whitelisted attrs;
  heading levels 2–3; links `http(s):`/`mailto:` only; drop `image`; cap depth (same cap the renderer uses) and
  total size (reject over ~100 KB JSON with a clear message).
- **Renderer** (`render.ts`): depth cap, `hardBreak`, nested-block plain text — the step 2 deferred items.

### Calendar

`build-ics.ts` emits `SEQUENCE:<sequence>` and `LAST-MODIFIED:<updated_at>` for each event, so calendar apps pick
up edits.

### Validation (Norwegian messages)

Title required; start and end required, end after start; slug format and unique per forum («Adressen er allerede i
bruk»); map link `http(s)`; alt text required when a cover is chosen; past meeting: start in the past and count
≥ 0; «Faktisk oppmøte» only accepted once the meeting has started, integer ≥ 0. Database errors (slug lock, unique) map to the same messages.

## Testing

- **pgTAP:** organizer of A can select drafts, insert, update, delete-draft in A and nothing in B; member and anon
  can't read drafts or write; organizer can't update `invitation_sent_at`/`published_at`/`forum_id`; slug lock
  after first publish (also after unpublish); `cancelled` refused; delete of a once-published ordinary meeting
  refused, of a historical one allowed;
  `sequence`/`updated_at` bump; storage insert/delete allowed only under own forum folder.
- **Vitest:** attendee-count rule (manual count wins, shown for non-historical past meetings), sanitiser, slugify, Oslo ↔ UTC conversion across DST, validation, renderer additions, ICS
  `SEQUENCE`/`LAST-MODIFIED`.
- **Playwright:** organizer creates a draft (not on `/ksuitf`), publishes (visible on `/ksuitf` and its page with
  cover), unpublishes; enters «Faktisk oppmøte» on a passed meeting and sees it on `/ksuitf`; records a past meeting with a count shown under «Tidligere møter»; member and anon get 404
  on `/admin/ksuitf`; organizer with a draft doesn't see it on `/ksuitf`.

## Left to the builder

- How e2e and pgTAP make a test user an organizer (seed user, SQL in test setup, or local service key in the test
  harness only).
- Client-side downscale details (canvas, output format, quality), file naming, deleting the old object on replace.
- Exact admin layout and styling within the existing theme and UI components.
- Tiptap packaging details (versions, SSR-safe mounting).

## Calls I made (not discussed)

- Membership `status` doesn't affect organizer access.
- Admin edit URLs use the meeting's UUID, not its slug.
- Delete is allowed for never-published drafts and for historical meetings; a once-published ordinary meeting
  can't be deleted (unpublish instead; cancellation comes in step 9).
- Historical meetings: editable (count too) in the past-meeting form, no unpublish.
- Organizer access ignores membership status; inactive (archived) forums are not reachable in admin.
- Event UUID generated server-side so the cover upload fits in one request.
- Entry point to admin is a link on `/me`.
- Description size cap ~100 KB; depth cap shared with the renderer.
- Editing requires JavaScript.
