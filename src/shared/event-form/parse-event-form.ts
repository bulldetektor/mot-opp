import { osloLocalToIso } from '#shared/format/oslo-time.ts';
import { parseRichTextField } from '#shared/rich-text/sanitize.ts';
import type { EventFormErrors, EventFormMode, EventFormValues, EventInput } from './types';

/** Mirrors the database constraint events_slug_check. */
const RESERVED_SLUGS = new Set(['admin', 'join', 'calendar']);
const SLUG_FORMAT = /^[a-z0-9]+(-[a-z0-9]+)*$/;
/** Highest attendee count we store; also keeps the value inside the int column. */
const MAX_ATTENDEE_COUNT = 100000;

function text(form: FormData, name: string): string {
	const value = form.get(name);
	return typeof value === 'string' ? value : '';
}

export function parseEventForm(
	form: FormData,
	opts: { mode: EventFormMode; now: Date; hasCover: boolean }
):
	| { ok: true; input: EventInput; cover: File | null }
	| { ok: false; errors: EventFormErrors; values: EventFormValues } {
	const values: EventFormValues = {
		title: text(form, 'title'),
		slug: text(form, 'slug'),
		starts_at: text(form, 'starts_at'),
		ends_at: text(form, 'ends_at'),
		venue_name: text(form, 'venue_name'),
		venue_address: text(form, 'venue_address'),
		map_url: text(form, 'map_url'),
		description: text(form, 'description'),
		cover_alt: text(form, 'cover_alt'),
		remove_cover: text(form, 'remove_cover'),
		attendee_count: text(form, 'attendee_count')
	};
	const errors: EventFormErrors = {};

	const title = values.title.trim();
	if (!title) errors.title = 'Skriv en tittel.';

	const slug = values.slug.trim();
	if (!slug) errors.slug = 'Skriv en adresse.';
	else if (RESERVED_SLUGS.has(slug.toLowerCase())) errors.slug = 'Denne adressen er reservert.';
	else if (!SLUG_FORMAT.test(slug)) errors.slug = 'Bruk små bokstaver, tall og bindestrek.';
	else if (slug.length > 60) errors.slug = 'Adressen kan være høyst 60 tegn.';

	let startsAt = '';
	const startRaw = values.starts_at.trim();
	if (!startRaw) errors.startsAt = 'Velg starttidspunkt.';
	else {
		const iso = osloLocalToIso(startRaw);
		if (iso) startsAt = iso;
		else errors.startsAt = 'Tidspunktet finnes ikke (sommertid).';
	}

	let endsAt = '';
	const endRaw = values.ends_at.trim();
	if (!endRaw) errors.endsAt = 'Velg sluttidspunkt.';
	else {
		const iso = osloLocalToIso(endRaw);
		if (iso) endsAt = iso;
		else errors.endsAt = 'Tidspunktet finnes ikke (sommertid).';
	}
	if (startsAt && endsAt && new Date(endsAt) <= new Date(startsAt))
		errors.endsAt = 'Slutt må være etter start.';
	if (startsAt && opts.mode === 'past' && new Date(startsAt) >= opts.now)
		errors.startsAt = 'Et tidligere møte må ha startet.';

	let mapUrl: string | null = null;
	// Phones often capitalise the first letter ("Https://"); the database check is case-sensitive.
	const mapRaw = values.map_url.trim().replace(/^https?:/i, (scheme) => scheme.toLowerCase());
	if (mapRaw) {
		if (/^https?:\/\//.test(mapRaw) && URL.canParse(mapRaw)) mapUrl = mapRaw;
		else errors.mapUrl = 'Kartlenken må starte med http:// eller https://.';
	}

	const description = parseRichTextField(values.description);
	if (!description.ok) errors.description = description.error;

	const file = form.get('cover');
	const cover = file instanceof File && file.size > 0 ? file : null;
	const removeCover = values.remove_cover === 'yes' && !cover;
	const coverAlt = values.cover_alt.trim();
	if (!coverAlt && (cover || (opts.hasCover && !removeCover)))
		errors.coverAlt = 'Beskriv bildet kort.';

	let attendeeCount: number | null = null;
	const countRaw = values.attendee_count.trim();
	if (countRaw) {
		if (!/^\d+$/.test(countRaw)) errors.attendeeCount = 'Skriv et helt tall (0 eller mer).';
		else if (Number(countRaw) > MAX_ATTENDEE_COUNT) errors.attendeeCount = 'Tallet er for stort.';
		else if (opts.mode === 'event' && startsAt && opts.now < new Date(startsAt))
			errors.attendeeCount = 'Oppmøte kan registreres når møtet har startet.';
		else attendeeCount = Number(countRaw);
	} else if (opts.mode === 'past') {
		errors.attendeeCount = 'Skriv hvor mange som kom.';
	}

	if (Object.keys(errors).length > 0 || !description.ok) return { ok: false, errors, values };

	return {
		ok: true,
		cover,
		input: {
			title,
			slug,
			startsAt,
			endsAt,
			venueName: values.venue_name.trim(),
			venueAddress: values.venue_address.trim(),
			mapUrl,
			description: description.doc,
			coverAlt: removeCover ? '' : coverAlt,
			removeCover,
			attendeeCount
		}
	};
}
