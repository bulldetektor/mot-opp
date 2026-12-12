import type { EventFormValues } from '#shared/event-form/types.ts';
import { isoToOsloLocal } from '#shared/format/oslo-time.ts';
import type { AdminEvent, EventStatus } from './types';

const EMPTY_DOC = JSON.stringify({ type: 'doc', content: [{ type: 'paragraph' }] });

/** A blank form for a new meeting. */
export function emptyFormValues(): EventFormValues {
	return {
		title: '',
		slug: '',
		starts_at: '',
		ends_at: '',
		venue_name: '',
		venue_address: '',
		map_url: '',
		description: EMPTY_DOC,
		cover_alt: '',
		remove_cover: '',
		attendee_count: ''
	};
}

/** The form filled from a stored meeting, times in Oslo local time. */
export function formValuesOf(event: AdminEvent): EventFormValues {
	return {
		title: event.title,
		slug: event.slug,
		starts_at: isoToOsloLocal(event.startsAt),
		ends_at: isoToOsloLocal(event.endsAt),
		venue_name: event.venueName,
		venue_address: event.venueAddress,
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
