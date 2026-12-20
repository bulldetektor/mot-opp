import { attendeeCount, attendeeCountLabel } from '#features/rsvp';
import { loadGoingCounts } from '#features/rsvp/server';
import type { Db } from '#shared/supabase/client.ts';
import { ADMIN_EVENT_COLUMNS, toAdminEvent } from './admin-event-row';
import type { AdminEventListItem } from './types';

/**
 * All meetings of a forum, drafts included (organizers read them through RLS).
 * Same split as the forum page: upcoming = not yet ended, soonest first;
 * past = ended, newest first.
 */
export async function listAdminEvents(
	db: Db,
	forumId: string,
	now: Date
): Promise<{ upcoming: AdminEventListItem[]; past: AdminEventListItem[] }> {
	const { data, error } = await db
		.from('events')
		.select(ADMIN_EVENT_COLUMNS)
		.eq('forum_id', forumId)
		.order('starts_at');
	if (error) {
		throw new Error(`Could not load meetings: ${error.code} ${error.message}`, { cause: error });
	}
	const going = await loadGoingCounts(
		db,
		data.map((row) => row.id)
	);
	const events = data
		.map(toAdminEvent)
		.map((e) => ({
			...e,
			// A draft has no public count yet.
			countLabel:
				e.status === 'draft'
					? null
					: attendeeCountLabel(
							attendeeCount(
								{
									manualCount: e.attendeeCount,
									going: going.get(e.id) ?? 0,
									cancelled: e.status === 'cancelled',
									endsAt: e.endsAt
								},
								now
							)
						)
		}))
		.sort((a, b) => a.startsAt.localeCompare(b.startsAt));
	return {
		upcoming: events.filter((e) => new Date(e.endsAt) >= now),
		past: events.filter((e) => new Date(e.endsAt) < now).reverse()
	};
}
