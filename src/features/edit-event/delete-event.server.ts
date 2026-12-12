import { removeCover } from '#shared/event-form/store-cover.server.ts';
import type { Db } from '#shared/supabase/client.ts';
import type { AdminEvent } from './types';

/**
 * Deletes a meeting, then its cover object. Returns false when nothing was deleted:
 * RLS allows deleting only never-published or historical meetings.
 */
export async function deleteEvent(db: Db, current: AdminEvent): Promise<boolean> {
	const { data, error } = await db.from('events').delete().eq('id', current.id).select('id');
	if (error) {
		throw new Error(`Could not delete meeting: ${error.code} ${error.message}`, { cause: error });
	}
	if (data.length === 0) return false;
	if (current.coverPath) await removeCover(db, current.coverPath);
	return true;
}
