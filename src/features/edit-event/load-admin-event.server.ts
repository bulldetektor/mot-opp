import type { Db } from '#shared/supabase/client.ts';
import { ADMIN_EVENT_COLUMNS, toAdminEvent } from './admin-event-row';
import type { AdminEvent } from './types';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** One meeting of the forum by id, or null (also for an id that is not a uuid). */
export async function loadAdminEvent(
	db: Db,
	forumId: string,
	id: string
): Promise<AdminEvent | null> {
	if (!UUID.test(id)) return null;
	const { data, error } = await db
		.from('events')
		.select(ADMIN_EVENT_COLUMNS)
		.eq('id', id)
		.eq('forum_id', forumId)
		.maybeSingle();
	if (error) {
		throw new Error(`Could not load meeting: ${error.code} ${error.message}`, { cause: error });
	}
	return data ? toAdminEvent(data) : null;
}
