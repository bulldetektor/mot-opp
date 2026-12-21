import type { Db } from '#shared/supabase/client.ts';
import type { MyRsvp } from './types';

/**
 * The meetings `userId` has said they are going to, split on whether they have ended.
 * Upcoming: soonest first. Past: newest first. Meetings the user can no longer see
 * (RLS returns a null event) or that are not published/cancelled are left out.
 */
export async function listMyRsvps(
	db: Db,
	userId: string,
	now: Date
): Promise<{ upcoming: MyRsvp[]; past: MyRsvp[] }> {
	const { data, error } = await db
		.from('rsvps')
		.select('events(slug, title, starts_at, ends_at, status, forums(slug, name))')
		.eq('profile_id', userId)
		.eq('response', 'going');
	if (error) {
		throw new Error(`Could not load RSVPs: ${error.code} ${error.message}`, { cause: error });
	}

	const meetings: MyRsvp[] = [];
	for (const { events } of data) {
		if (!events?.forums || (events.status !== 'published' && events.status !== 'cancelled')) {
			continue;
		}
		meetings.push({
			forumSlug: events.forums.slug,
			forumName: events.forums.name,
			eventSlug: events.slug,
			title: events.title,
			startsAt: events.starts_at,
			endsAt: events.ends_at,
			cancelled: events.status === 'cancelled'
		});
	}
	const time = (iso: string) => new Date(iso).getTime();
	const isUpcoming = (m: MyRsvp) => time(m.endsAt) >= now.getTime();
	return {
		upcoming: meetings.filter(isUpcoming).sort((a, b) => time(a.startsAt) - time(b.startsAt)),
		past: meetings.filter((m) => !isUpcoming(m)).sort((a, b) => time(b.startsAt) - time(a.startsAt))
	};
}
