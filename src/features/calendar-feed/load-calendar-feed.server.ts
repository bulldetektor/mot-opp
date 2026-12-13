import type { Db } from '#shared/supabase/client.ts';
import { feedIcs } from './feed-ics';

/**
 * The calendar for one active forum: all its visible meetings (published and
 * cancelled, past and future), or null if the forum is unknown or inactive.
 */
export async function loadCalendarFeed(
	db: Db,
	forumSlug: string,
	siteUrl: string
): Promise<string | null> {
	const { data, error } = await db
		.from('forums')
		.select(
			'name, events(id, slug, title, starts_at, ends_at, venue_name, venue_address, venue_postal_code, venue_city, directions, description_json, status, sequence, updated_at)'
		)
		.eq('slug', forumSlug)
		// Organizers can read drafts through RLS; the feed must not publish them.
		.in('events.status', ['published', 'cancelled'])
		.order('starts_at', { referencedTable: 'events' })
		.maybeSingle();

	if (error) {
		// Details go to the server log only; the visitor sees the generic error page.
		throw new Error(`Could not load calendar: ${error.code} ${error.message}`, { cause: error });
	}
	if (!data) return null;

	return feedIcs(data.name, forumSlug, data.events ?? [], siteUrl, new Date());
}
