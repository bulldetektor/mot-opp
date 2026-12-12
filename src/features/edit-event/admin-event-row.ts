import { sanitizeRichText } from '#shared/rich-text/sanitize.ts';
import type { AdminEvent, EventStatus } from './types';

/** The columns the admin area reads from public.events. */
export const ADMIN_EVENT_COLUMNS =
	'id, slug, title, starts_at, ends_at, status, is_historical, manual_attendee_count, published_at, venue_name, venue_address, venue_postal_code, venue_city, directions, map_url, description_json, cover_image_path, cover_image_alt';

export type AdminEventRow = {
	id: string;
	slug: string;
	title: string;
	starts_at: string;
	ends_at: string;
	status: string;
	is_historical: boolean;
	manual_attendee_count: number | null;
	published_at: string | null;
	venue_name: string;
	venue_address: string;
	venue_postal_code: string;
	venue_city: string;
	directions: string;
	map_url: string | null;
	description_json: unknown;
	cover_image_path: string | null;
	cover_image_alt: string | null;
};

const STATUSES: EventStatus[] = ['draft', 'published', 'cancelled'];

export function toAdminEvent(row: AdminEventRow): AdminEvent {
	if (!STATUSES.includes(row.status as EventStatus)) {
		throw new Error(`Unknown meeting status: ${row.status}`);
	}
	return {
		id: row.id,
		slug: row.slug,
		title: row.title,
		startsAt: row.starts_at,
		endsAt: row.ends_at,
		status: row.status as EventStatus,
		isHistorical: row.is_historical,
		attendeeCount: row.manual_attendee_count,
		publishedAt: row.published_at,
		venueName: row.venue_name,
		venueAddress: row.venue_address,
		venuePostalCode: row.venue_postal_code,
		venueCity: row.venue_city,
		directions: row.directions,
		mapUrl: row.map_url,
		// Through the sanitiser, so the editor always gets a document it can load.
		description: sanitizeRichText(row.description_json),
		coverPath: row.cover_image_path,
		coverAlt: row.cover_image_alt ?? ''
	};
}
