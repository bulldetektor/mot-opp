import { loadGoingCounts } from '#features/rsvp/server';
import type { Db } from '#shared/supabase/client.ts';
import { splitEvents } from './split-events';
import type { ForumPageData } from './types';

/**
 * One active forum by slug with its visible meetings, or null if the forum does not
 * exist or is inactive (RLS hides inactive forums; drafts are filtered explicitly).
 */
export async function loadForumPage(
	db: Db,
	slug: string,
	now: Date
): Promise<ForumPageData | null> {
	const { data, error } = await db
		.from('forums')
		.select(
			'slug, name, description, events(id, slug, title, starts_at, ends_at, venue_name, status, is_historical, manual_attendee_count)'
		)
		.eq('slug', slug)
		// Organizers can read drafts through RLS; the public page must not show them.
		.in('events.status', ['published', 'cancelled'])
		.maybeSingle();

	if (error) {
		// Details go to the server log only; the visitor sees the generic error page.
		throw new Error(`Could not load forum: ${error.code} ${error.message}`, { cause: error });
	}
	if (!data) return null;

	const { events, ...forum } = data;
	const rows = events ?? [];
	const going = await loadGoingCounts(
		db,
		rows.map((e) => e.id)
	);
	return { forum, ...splitEvents(rows, going, now) };
}
