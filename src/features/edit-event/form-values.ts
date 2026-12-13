import type { EventFormValues } from '#shared/event-form/types.ts';
import { isoToOsloLocal } from '#shared/format/oslo-time.ts';
import type { AdminEvent, EventStatus } from './types';

const EMPTY_DOC = JSON.stringify({ type: 'doc', content: [{ type: 'paragraph' }] });

/** A blank form for a new meeting. */
export function emptyFormValues(): EventFormValues {
	return {
		title: '',
		date: '',
		start_time: '',
		duration: '',
		venue_name: '',
		venue_address: '',
		venue_postal_code: '',
		venue_city: '',
		directions: '',
		map_url: '',
		description: EMPTY_DOC,
		cover_alt: '',
		remove_cover: '',
		attendee_count: ''
	};
}

/** The form filled from a stored meeting: date and start in Oslo local time, length in minutes. */
export function formValuesOf(event: AdminEvent): EventFormValues {
	const local = isoToOsloLocal(event.startsAt);
	return {
		title: event.title,
		date: local.slice(0, 10),
		start_time: local.slice(11),
		duration: String(Math.round((Date.parse(event.endsAt) - Date.parse(event.startsAt)) / 60000)),
		venue_name: event.venueName,
		venue_address: event.venueAddress,
		venue_postal_code: event.venuePostalCode,
		venue_city: event.venueCity,
		directions: event.directions,
		map_url: event.mapUrl ?? '',
		description: JSON.stringify(event.description),
		cover_alt: event.coverAlt,
		remove_cover: '',
		attendee_count: event.attendeeCount === null ? '' : String(event.attendeeCount)
	};
}

export const STATUS_LABELS: Record<EventStatus, string> = {
	draft: 'Utkast',
	published: 'Publisert',
	cancelled: 'Avlyst'
};
