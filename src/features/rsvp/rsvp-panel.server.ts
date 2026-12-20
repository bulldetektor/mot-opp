import type { Db } from '#shared/supabase/client.ts';
import type { PublicAttendee, RsvpPanel } from './types';

/**
 * What the signed-in user sees of a meeting's RSVP: their own sign-up, whether they
 * must give a name first, and (while `namesVisible`) who is coming.
 */
export async function loadRsvpPanel(
	db: Db,
	userId: string | null,
	eventId: string,
	namesVisible: boolean
): Promise<RsvpPanel> {
	if (!userId) return { signedIn: false };

	const [mine, profile, attendees] = await Promise.all([
		db
			.from('rsvps')
			.select('is_anonymous')
			.eq('event_id', eventId)
			.eq('profile_id', userId)
			.eq('response', 'going')
			.maybeSingle(),
		db.from('profiles').select('name').eq('id', userId).single(),
		namesVisible ? loadAttendees(db, eventId) : Promise.resolve([])
	]);
	for (const { error } of [mine, profile]) {
		if (error) {
			throw new Error(`Could not load RSVP: ${error.code} ${error.message}`, { cause: error });
		}
	}
	return {
		signedIn: true,
		mine: mine.data ? { anonymous: mine.data.is_anonymous } : null,
		needsName: profile.data?.name === '',
		attendees
	};
}

async function loadAttendees(db: Db, eventId: string): Promise<PublicAttendee[]> {
	const { data, error } = await db.rpc('event_attendees_public', { p_event_id: eventId });
	if (error) {
		throw new Error(`Could not load RSVP: ${error.code} ${error.message}`, { cause: error });
	}
	return data.map((row) => ({
		// Null for other people's anonymous rows and deleted users; the generated type misses it.
		name: (row.name as string | null) ?? null,
		isSelf: row.is_self,
		isAnonymous: row.is_anonymous
	}));
}
