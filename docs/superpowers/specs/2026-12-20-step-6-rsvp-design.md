# Step 6 — RSVP to a meeting: design

- **Date:** 2026-12-20
- **Roadmap:** step 6, «Påmelding til møte» ([2026-11-28-motopp-veikart.md](../plans/2026-11-28-motopp-veikart.md))
- **Spec:** [2026-11-25-motopp-design.md](2026-11-25-motopp-design.md) §4 `rsvps`, «Antall deltakere», §6 `/[forum]/[event]`, `/me`, admin «Deltakere»
- **Builds on:** step 3 (sign-in, `profiles`, `/me`), step 4 (`follow_forum` pattern), step 5 (`is_forum_organizer`, `manual_attendee_count`, admin area)

## Intent

MøtOpp replaces Meetup for forums like KSU IT-Forum. On Meetup people sign up for a meeting and can see who else is
coming, which is itself a reason to come. Step 6 lets a signed-in person sign up for (and withdraw from) a meeting,
shows how many and who are coming, gives organizers the list they need at the door, and lists a person's own
sign-ups on `/me`. The RSVP rules are built for signed-in users first so step 7 can put the same logic behind
signed e-mail links.

## Goals

- **Sign up / withdraw** on `/[forum]/[event]`: «Meld meg på» and «Meld meg av» for any signed-in user.
- **Anonymous choice** when signing up: «Vis meg som anonym for andre deltakere». Can be switched later without
  withdrawing.
- **Name on sign-up:** if the profile has no name, the sign-up box asks for one and saves it to the profile.
- **Count and names on the meeting page:** before the meeting, the sign-up count; signed-in users also see who is
  coming (anonymous people counted, not named). After the meeting, only a number.
- **Count on the forum page** (`/[forum]`, upcoming and past meetings) by the same rule.
- **Organizers** of the forum see the full attendee list (anonymous people included) and download it as CSV.
- **`/me`** gets «Mine påmeldinger».

## Non-goals (this step)

- **E-mail of any kind:** no sign-up confirmation, no invitation links (step 7), no reminders or cancellation
  notices (step 9).
- **Capacity limits, waiting lists.**
- **RSVP by signed link** (step 7), **data export / deletion** of RSVPs (step 11).
- **Signing up changes nothing about following the forum** (user's choice A). The sign-up box only _offers_
  «Følg {forum}» when the user doesn't follow it.
- **Counts on the portal (`/`).** The portal stays as it is.

## Anti-goals

- **Attendee names reaching anyone signed out**, search engines, or a shared cache.
- **Names of attendees after the meeting** reaching anyone but the forum's organizers.
- **A signed-in user reading other people's RSVP rows** or another forum's attendee list.
- **Signing someone up to a forum's e-mail** by signing up for a meeting (consent stays per forum, spec §6).
- **An anonymous person believing they are hidden from the organizer.** The checkbox copy says «for andre
  deltakere».

## Constraints

- English URLs, Norwegian bokmål UI copy. Vertical slices under `src/features/`; routes thin and may compose
  several slices; slices don't import each other's internals (roadmap rule 3).
- Mutations only on POST (spec §5). The form works without JS.
- RLS on every table; pgTAP covers the access rules.
- Step 5's rule stands: **a typed-in count (`manual_attendee_count`) wins whenever it is set**; otherwise the RSVP
  count.
- `profiles.name` can be `''`: sign-in asks only for e-mail.
- Admin pages return 404 to non-organizers (`requireOrganizerForum`) and are `private, no-store`.

## Approaches

|                | Approach                                                                                                                                                                                                        | Trade-off                                                                                                                                             |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| **1 (chosen)** | **Database functions for reads and writes.** `rsvps` RLS allows only own rows and organizers' rows; a `security definer` function writes RSVPs and others return counts, visible names, and the organizer list. | Same pattern as `follow_forum`; every rule in one place, testable in pgTAP; step 7 can call the same core. More SQL than direct table access.         |
| 2              | **Direct table writes + trigger**, as `events_admin_rules` in step 5; reads through a definer-rights view.                                                                                                      | Simple writes, but definer views are flagged by Supabase's advisor, and the name/anonymity/time rule ends up split across policies, trigger and view. |
| 3              | **Denormalised `rsvp_count` column on `events`**, kept by trigger.                                                                                                                                              | Free count reads, but more moving parts to keep in sync for a handful of meetings per forum, and names still need a function.                         |

The user chose 1.

## Design

### Display rules (decided by the user unless marked)

Let `going` = number of RSVPs with `response = 'going'` (anonymous included), and `manual` = `manual_attendee_count`.

| Meeting state                             | Count shown                                                                | Names shown                                                                        | Sign-up box                 |
| ----------------------------------------- | -------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- | --------------------------- |
| Published, before start                   | `manual` set → «Oppmøte: N»; else «N påmeldte» / «Ingen påmeldte ennå»     | Signed in: names + «og N anonyme». Signed out: «Logg inn for å se hvem som kommer» | Open                        |
| Published, started, not ended _(my call)_ | as above                                                                   | as above                                                                           | Closed (no button)          |
| Published, ended                          | `manual` set → «Oppmøte: N»; else `going > 0` → «N påmeldte»; else nothing | None (anyone but organizers)                                                       | Closed                      |
| Historical (`is_historical`)              | «Oppmøte: N» (manual is required)                                          | None                                                                               | Closed                      |
| Cancelled _(my call)_                     | None                                                                       | None                                                                               | Closed; existing RSVPs kept |

- **«Before the meeting» for names = until `ends_at`**; **sign-up closes at `starts_at`** _(my call: nobody
  signs up for a meeting that has begun, but people at it can still see who's there)_.
- **Label honesty** (user agreed): the RSVP number is always «påmeldte»; only the typed-in number is «Oppmøte».
- **Names** are `profiles.name`, in sign-up order _(my call: name only, no company)_. The signed-in viewer's own
  entry shows even if they chose anonymous, marked «(du, anonym)» _(my call)_.
- The forum page lists use the same count rule (no names there).

### Data: `rsvps` (migration)

As spec §4, plus one column:

- `id uuid pk`, `event_id uuid not null references events on delete cascade`, `profile_id uuid null references
profiles on delete set null`, `response text not null check in ('going','not_going')`,
  **`is_anonymous boolean not null default false`** (new; spec §4 is updated), `responded_at timestamptz not null
default now()`.
- Unique (`event_id`, `profile_id`) where `profile_id is not null`.
- **Withdrawing sets `response = 'not_going'`**, it does not delete _(my call: matches spec §4, and step 7's link
  can answer «Kan ikke komme»)_.

**RLS:** `authenticated` may `select` own rows, and rows of meetings in forums where `is_forum_organizer`. No
client insert/update/delete grants. `anon` gets nothing on the table.

### Functions

All `security definer`, `set search_path = ''`, `revoke … from public`, explicit grants.

- **`rsvp(p_event_id uuid, p_going boolean, p_anonymous boolean, p_name text default null) returns text`** —
  `authenticated` only. Uses `auth.uid()`. Returns a status the slice maps to copy: `ok`, `closed` (cancelled,
  historical, or `now() >= starts_at`), `not_found` (unknown event or a draft, so drafts aren't revealed),
  `name_required`, `invalid_name` (over 100 characters).
  - `p_going = true`: if the profile name is `''`, a trimmed non-empty `p_name` (≤100) is required and is saved to
    `profiles.name`; otherwise `p_name` is ignored _(my call: the field only appears when the name is empty, so
    this never overwrites a name)_. Upserts the row with `response='going'`, `is_anonymous = p_anonymous`,
    `responded_at = now()`.
  - `p_going = false`: sets an existing row to `not_going`; no row → `ok` (idempotent). The `closed` check applies
    to withdrawing too _(my call: once a meeting has started or is cancelled, RSVPs are frozen)_.
  - Switching anonymity = calling again with `p_going = true` and the new flag.
  - _Builder may_ split the body into an internal function keyed by profile id (no client grant) so step 7 can
    call it from the signed-link path.
- **`event_rsvp_counts(p_event_ids uuid[]) returns table(event_id uuid, going integer)`** — `anon` and
  `authenticated`. Only counts meetings with status `published` or `cancelled` (never drafts). Used by the meeting
  page and the forum page.
- **`event_attendees_public(p_event_id uuid) returns table(name text, is_self boolean, is_anonymous boolean)`**
  — `authenticated` only. Returns rows only when the meeting is published, not historical, and `now() < ends_at`;
  otherwise empty. Anonymous rows come back with `name = null` except the caller's own. The page derives «og N
  anonyme» from the rows.
- **`event_attendee_list(p_event_id uuid) returns table(name, email, company, is_anonymous, responded_at)`** —
  `authenticated`; returns rows only if `is_forum_organizer` of the meeting's forum, otherwise empty. `going` only.
  Rows whose `profile_id` is null (deleted user, step 11) come back as name «Slettet bruker», email/company null.

### Slices and pages

- **`rsvp`** (new): `RsvpBox.svelte` (button, anonymous checkbox, name field when needed, «Følg {forum}» hint when
  not following, «Logg inn for å melde deg på» for signed-out → `/log-in?next=/{forum}/{event}`),
  `AttendeeNames.svelte`, server functions to load the viewer's RSVP state + visible names and to call `rsvp(...)`.
  Actions live on `/[forum]/[event]/+page.server.ts` (`?/rsvp`, `?/withdraw`; switching anonymity re-posts `?/rsvp`). Signed-out POST →
  redirect to sign-in.
- **`view-event`** (changed): reads `going` via `event_rsvp_counts` and applies the display table above.
- **`view-forum`** (changed): selects event `id`s, fetches counts in one call, applies the count rule in
  `split-events.ts` (replaces the «RSVP fallback arrives in step 6» comment).
- **`list-attendees`** (new): `/admin/[forum]/events/[id]/attendees` (table: name, e-mail, company, anonymous,
  signed up at Oslo time) and `/admin/[forum]/events/[id]/attendees.csv` _(my call on paths)_. Linked from the
  admin overview's count and from the edit page. CSV: UTF-8 with BOM (Excel), `;`-separated _(my call: Norwegian
  Excel)_, columns Navn, E-post, Firma, Anonym (Ja/Nei), Påmeldt; cells starting with `= + - @` are prefixed with
  `'` against formula injection. File name `{forum}-{event-slug}-deltakere.csv`.
- **Admin overview** (`edit-event`): the count column applies the same rule (manual, else RSVP count, else «–»).
- **`my-rsvps`** (new): «Mine påmeldinger» on `/me`: upcoming meetings you're going to (soonest first) and past ones
  (newest first), each with forum name, title, date and a link to the meeting page; cancelled ones marked «Avlyst»
  _(my call: withdrawing happens on the meeting page, not from `/me`)_. Empty state «Du er ikke påmeldt noen møter».

### Caching

When a user is signed in, `/[forum]/[event]` sets `cache-control: private, no-store` (it carries names and
personal state). Signed-out responses are unchanged.

### Spec updates (same PR)

- §4 `rsvps`: add `is_anonymous`.
- §4 «Antall deltakere»: the «påmeldte» / «Oppmøte» labels and the names rule above.
- §6 `/[forum]/[event]`: names for signed-in users before the meeting.

## Testing

- **pgTAP:** anon can't read `rsvps` or call `rsvp`/`event_attendees_public`/`event_attendee_list`; a user reads
  only own rows; organizer of the forum reads its rows, organizer of another forum doesn't; `rsvp` returns `closed`
  for draft, cancelled, historical and started meetings, `name_required` for an empty profile name, saves the name
  when given; withdraw sets `not_going` and is idempotent; counts exclude `not_going` and drafts;
  `event_attendees_public` hides anonymous names (but not the caller's own) and returns nothing after `ends_at`;
  `event_attendee_list` returns «Slettet bruker» for null profiles.
- **Vitest:** display rule (all rows of the table), CSV escaping/BOM/separator, status → copy mapping.
- **Playwright** (seed forum `e2e-admin`): member signs up → count goes up and own name shows; switches to
  anonymous → «og 1 anonyme»; withdraws → count goes down; empty-name user is asked for a name; signed-out visitor
  sees count and «Logg inn for å se hvem som kommer», no names; organizer sees list and downloads CSV; `/me` lists
  the sign-up; no-JS sign-up works.

## Left to the builder

- Exact copy beyond what's quoted, layout of the sign-up box and lists.
- Whether `rsvp` is split into a client-facing wrapper and an internal core.
- Migration file name, function names if a clearer one fits, seed data for e2e.
