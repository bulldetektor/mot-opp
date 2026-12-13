import { osloLocalToIso } from '#shared/format/oslo-time.ts';
import { parseRichTextField } from '#shared/rich-text/sanitize.ts';
import type { EventFormErrors, EventFormMode, EventFormValues, EventInput } from './types';

/** Highest attendee count we store; also keeps the value inside the int column. */
const MAX_ATTENDEE_COUNT = 100000;
const MAX_DIRECTIONS_LENGTH = 1000;
const MINUTE_MS = 60 * 1000;
/** Longest meeting we accept: 366 days. Keeps the end instant a valid date. */
const MAX_DURATION_MINUTES = 366 * 24 * 60;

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
		date: text(form, 'date'),
		start_time: text(form, 'start_time'),
		duration: text(form, 'duration'),
		venue_name: text(form, 'venue_name'),
		venue_address: text(form, 'venue_address'),
		venue_postal_code: text(form, 'venue_postal_code'),
		venue_city: text(form, 'venue_city'),
		directions: text(form, 'directions'),
		map_url: text(form, 'map_url'),
		description: text(form, 'description'),
		cover_alt: text(form, 'cover_alt'),
		remove_cover: text(form, 'remove_cover'),
		attendee_count: text(form, 'attendee_count')
	};
	const errors: EventFormErrors = {};

	const title = values.title.trim();
	if (!title) errors.title = 'Skriv en tittel.';

	const date = values.date.trim();
	const startTime = values.start_time.trim();
	let startsAt = '';
	let endsAt = '';
	if (!date) errors.date = 'Velg dato.';
	if (!startTime) errors.startTime = 'Velg starttidspunkt.';
	if (date && startTime) {
		const iso = osloLocalToIso(`${date}T${startTime}`);
		if (iso) startsAt = iso;
		else errors.startTime = 'Tidspunktet finnes ikke (sommertid).';
	}

	const durationRaw = values.duration.trim();
	const durationMinutes = /^\d+$/.test(durationRaw) ? Number(durationRaw) : 0;
	if (durationMinutes <= 0 || durationMinutes > MAX_DURATION_MINUTES)
		errors.duration = 'Velg varighet.';
	else if (startsAt)
		endsAt = new Date(new Date(startsAt).getTime() + durationMinutes * MINUTE_MS).toISOString();

	if (startsAt && opts.mode === 'past' && new Date(startsAt) >= opts.now)
		errors.date = 'Et tidligere møte må ha startet.';

	const venuePostalCode = values.venue_postal_code.trim();
	if (!/^(\d{4})?$/.test(venuePostalCode))
		errors.venuePostalCode = 'Postnummeret må ha fire siffer.';

	// Multipart posts send line breaks as CRLF; the textarea's maxlength counts one per break.
	const directions = values.directions.replace(/\r\n?/g, '\n').trim();
	if (directions.length > MAX_DIRECTIONS_LENGTH)
		errors.directions = 'Teksten kan ha høyst 1000 tegn.';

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
			startsAt,
			endsAt,
			venueName: values.venue_name.trim(),
			venueAddress: values.venue_address.trim(),
			venuePostalCode,
			venueCity: values.venue_city.trim(),
			directions,
			mapUrl,
			description: description.doc,
			coverAlt: removeCover ? '' : coverAlt,
			removeCover,
			attendeeCount
		}
	};
}
