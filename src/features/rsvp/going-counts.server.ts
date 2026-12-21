import type { Db } from '#shared/supabase/client.ts';

/** Going-RSVP count per event id. Events nobody is going to are absent from the map. */
export async function loadGoingCounts(db: Db, eventIds: string[]): Promise<Map<string, number>> {
	if (eventIds.length === 0) return new Map();
	const { data, error } = await db.rpc('event_rsvp_counts', { p_event_ids: eventIds });
	if (error) {
		throw new Error(`Could not load RSVP counts: ${error.code} ${error.message}`, { cause: error });
	}
	return new Map(data.map((row) => [row.event_id, row.going]));
}
