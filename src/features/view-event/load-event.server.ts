import { renderWebHtml, toPlainText } from '#shared/rich-text/render.ts';
import type { Db } from '#shared/supabase/client.ts';
import type { EventDetails } from './types';

/**
 * One visible meeting by forum and meeting slug, or null. RLS hides drafts and
 * meetings of inactive forums, and the inner join rejects a meeting under the wrong forum.
 */
export async function loadEvent(
	db: Db,
	forumSlug: string,
	eventSlug: string
): Promise<EventDetails | null> {
	const { data, error } = await db
		.from('events')
		.select(
			'id, slug, title, starts_at, ends_at, venue_name, venue_address, map_url, description_json, status, is_historical, manual_attendee_count, forums!inner(slug, name)'
		)
		.eq('slug', eventSlug)
		.eq('forums.slug', forumSlug)
		.maybeSingle();

	if (error) {
		// Details go to the server log only; the visitor sees the generic error page.
		throw new Error(`Could not load meeting: ${error.code} ${error.message}`, { cause: error });
	}
	if (!data) return null;

	return {
		id: data.id,
		slug: data.slug,
		title: data.title,
		startsAt: data.starts_at,
		endsAt: data.ends_at,
		venueName: data.venue_name,
		venueAddress: data.venue_address,
		mapUrl: data.map_url,
		cancelled: data.status === 'cancelled',
		attendeeCount: data.is_historical ? data.manual_attendee_count : null,
		forumSlug: data.forums.slug,
		forumName: data.forums.name,
		descriptionHtml: renderWebHtml(data.description_json),
		descriptionText: toPlainText(data.description_json)
	};
}
