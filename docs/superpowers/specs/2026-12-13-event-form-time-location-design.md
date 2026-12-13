# Meeting form: time, location and directions — design

- **Date:** 2026-12-13
- **Builds on:** step 5 ([2026-12-12-step-5-admin-events-design.md](2026-12-12-step-5-admin-events-design.md))
- **Prior art:** Meetup's «new event» form (date + time + duration; location; «How to find us»)

## Intent

The step 5 meeting form is awkward for Norwegian organizers: the browser's date-time picker shows am/pm, «Sted»
reads as «town» next to an address, the postal code has no field of its own, the web address (slug) is a field
nobody should have to think about, and there is nowhere to tell people how to find the room.

## Goals

- **No web-address field.** The slug is generated from the title; editable only by the system.
- **Time like Meetup, 24-hour clock:** «Dato» (date picker), «Start» (list 00:00–23:45 in 15-minute steps),
  «Varighet» (list 30 min–8 timer in half-hour steps). End = start + duration.
- **Location fields in this order:** «Gateadresse», «Postnummer» + «Poststed» (side by side), «Lokasjon» (the
  venue's name, optional, e.g. «Kristiansund bibliotek»), «Kartlenke», «Slik finner du fram».
- **Poststed is filled in automatically** from a valid postal code (still editable).
- **«Slik finner du fram»:** plain multi-line text, shown on the meeting page under the address and added to the
  calendar file.

## Non-goals

- **Address search with a map** (approach A below) — recorded as a follow-up.
- Online/hybrid meetings, multi-day meetings in the form.

## Approaches

- **A. Address search with a map:** Kartverket's open address API fills street, postal code and town and stores
  coordinates; OpenStreetMap map with a pin; map link generated. Most Meetup-like, about three times the work.
- **B. Plain fields — chosen.** Separate street, postal code, town, venue name and directions; town filled from
  the postal code; map link stays a pasted field.

The user picked **B now, A later** (added to the follow-ups).

## Design

### Database (one migration)

- New `events` columns: `venue_postal_code text not null default ''` (check `~ '^([0-9]{4})?$'`),
  `venue_city text not null default ''`, `directions text not null default ''` (check `length <= 1000`).
  Granted like the other venue columns (public select; organizer insert/update).
- `venue_name` is shown as «Lokasjon»; `venue_address` now holds the street only.
- **Backfill:** rows whose `venue_address` matches `^(.*), ([0-9]{4}) (.+)$` are split into street, postal code
  and town. Others are left untouched. Seed data updated to the split form.
- `sequence` also bumps when the new columns change on a published meeting.

### Slug

- Create: `slugify(title)`; empty → `mote`; reserved (`admin`, `join`, `calendar`) or taken in the forum → add
  `-2`, `-3`, … (within 60 chars). A unique-violation race retries once with the next suffix.
- Save of a never-published meeting whose title changed: regenerated the same way (excluding itself).
- Once `published_at` is set the slug never changes (unchanged DB rule).
- The admin edit page shows the public address read-only as a link once published (e.g. «motopp.no/ksuitf/julemote»).

### Time

- Form fields `date` (`type="date"`), `start_time` (select, `HH:MM`), `duration` (select, minutes 30…480 step 30).
- Server: `starts_at = osloLocalToIso(date + 'T' + start_time)`, `ends_at = starts_at + duration`. Same DST rules
  and messages as today; missing date → «Velg dato.», missing start → «Velg starttidspunkt.».
- Editing a meeting whose length isn't in the list (or isn't a whole half hour, or is over 8 h): its own length
  is added to the list as the selected option, so saving keeps it.
- Past-meeting mode works the same way.

### Postal code → town

- In the browser, when «Postnummer» has 4 digits and «Poststed» is empty or was auto-filled, look up the town via
  Kartverket's open address API (`https://ws.geonorge.no/adresser/v1/sok?postnummer=NNNN&treffPerSide=1`, field
  `poststed`). Failure or no hit → nothing happens; the organizer types it.
- Server validation: postal code empty or 4 digits («Postnummeret må ha fire siffer.»).

### Display

- Meeting page «Sted» block: Lokasjon, street, «6517 Kristiansund», map link; then «Slik finner du fram» with line
  breaks kept (escaped text, no HTML).
- ICS `LOCATION`: venue name, street, «postal code town» joined with «, ». `DESCRIPTION` gets
  «Slik finner du fram: …» after the description when set.

### Testing

- Unit: slug generation (empty, reserved, taken, suffix past 60 chars), time parsing (duration, DST, odd existing
  length kept), postal code validation, ICS location/directions, backfill regex (pgTAP).
- e2e (in `e2e-admin`): create a meeting with date/start/duration and split address + directions; the public page
  shows «6517 Kristiansund» and the directions; no slug field on the form; the time list has no am/pm.

## Left to the builder

- Exact layout of date/start/duration and postal code/town on narrow screens.
- How the «auto-filled» state of Poststed is tracked.

## Calls I made

- Field order follows the request: street first, venue name after the postal code/town.
- Directions are plain text, max 1000 characters, no formatting.
- Duration list stops at 8 hours; longer meetings keep their length when edited but can't be created in the form.
- The town lookup runs from the organizer's browser; no server-side call.
