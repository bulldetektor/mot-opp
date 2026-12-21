import type { Db } from '#shared/supabase/client.ts';
import type { Attendee } from './types';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const failed = (what: string, cause: { code: string; message: string }) =>
	new Error(`Could not load ${what}: ${cause.code} ${cause.message}`, { cause });

/**
 * A meeting of the forum with everyone going, or null (also for an id that is not a
 * uuid). The database only returns rows to organizers of the forum.
 */
export async function loadAttendees(
	db: Db,
	forumId: string,
	eventId: string
): Promise<{
	event: { id: string; slug: string; title: string; startsAt: string };
	attendees: Attendee[];
} | null> {
	if (!UUID.test(eventId)) return null;
	const event = await db
		.from('events')
		.select('id, slug, title, starts_at')
		.eq('id', eventId)
		.eq('forum_id', forumId)
		.maybeSingle();
	if (event.error) throw failed('meeting', event.error);
	if (!event.data) return null;

	const list = await db.rpc('event_attendee_list', { p_event_id: eventId });
	if (list.error) throw failed('attendees', list.error);
	// The generated types say string; deleted users have no email or company.
	const attendees = list.data.map((row) => ({
		name: row.name,
		email: row.email,
		company: row.company,
		anonymous: row.is_anonymous,
		respondedAt: row.responded_at
	}));
	const { id, slug, title, starts_at } = event.data;
	return { event: { id, slug, title, startsAt: starts_at }, attendees };
}
