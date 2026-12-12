import { renderWebHtml, toPlainText } from '#shared/rich-text/render.ts';
import { coverImageUrl } from '#shared/storage/cover-url.ts';
import type { Db } from '#shared/supabase/client.ts';
import type { EventDetails } from './types';

/**
 * One public meeting by forum and meeting slug, or null. Drafts are filtered out
 * explicitly (organizers can read them through RLS), RLS hides meetings of inactive
 * forums, and the inner join rejects a meeting under the wrong forum.
 */
export async function loadEvent(
	db: Db,
	forumSlug: string,
	eventSlug: string,
	supabaseUrl: string
): Promise<EventDetails | null> {
	const { data, error } = await db
		.from('events')
		.select(
			'id, slug, title, starts_at, ends_at, venue_name, venue_address, venue_postal_code, venue_city, directions, map_url, description_json, status, is_historical, manual_attendee_count, cover_image_path, cover_image_alt, sequence, updated_at, forums!inner(slug, name)'
		)
		.eq('slug', eventSlug)
		.eq('forums.slug', forumSlug)
		.in('status', ['published', 'cancelled'])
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
		venuePostalCode: data.venue_postal_code,
		venueCity: data.venue_city,
		directions: data.directions,
		mapUrl: data.map_url,
		cancelled: data.status === 'cancelled',
		// RSVP fallback arrives in step 6.
		attendeeCount: data.manual_attendee_count ?? null,
		cover: data.cover_image_path
			? { url: coverImageUrl(supabaseUrl, data.cover_image_path), alt: data.cover_image_alt ?? '' }
			: null,
		sequence: data.sequence,
		updatedAt: data.updated_at,
		forumSlug: data.forums.slug,
		forumName: data.forums.name,
		descriptionHtml: renderWebHtml(data.description_json),
		descriptionText: toPlainText(data.description_json)
	};
}
