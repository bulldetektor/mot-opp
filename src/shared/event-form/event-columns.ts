import type { Json } from '#shared/supabase/database.types.ts';
import type { EventInput } from './types';

/**
 * The event columns that creating, updating and recording a meeting all write from
 * the form. Never id, forum_id, slug, status, published_at, is_historical or the cover.
 */
export function eventColumns(input: EventInput) {
	return {
		title: input.title,
		starts_at: input.startsAt,
		ends_at: input.endsAt,
		venue_name: input.venueName,
		venue_address: input.venueAddress,
		venue_postal_code: input.venuePostalCode,
		venue_city: input.venueCity,
		directions: input.directions,
		map_url: input.mapUrl,
		description_json: input.description as NonNullable<Json>,
		manual_attendee_count: input.attendeeCount
	};
}
