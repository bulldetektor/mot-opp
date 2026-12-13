import type { Db } from '#shared/supabase/client.ts';
import { freeSlug } from './pick-slug.ts';

/**
 * A free web address for a meeting title in this forum. Organizers see all their
 * forum's meetings (RLS), so drafts count as taken too; `excludeId` leaves out the
 * meeting being renamed.
 */
export async function pickSlug(
	db: Db,
	forumId: string,
	title: string,
	excludeId?: string
): Promise<string> {
	let query = db.from('events').select('slug').eq('forum_id', forumId);
	if (excludeId) query = query.neq('id', excludeId);
	const { data, error } = await query;
	if (error) {
		console.error(`Could not pick web address: ${error.code ?? ''} ${error.message ?? ''}`);
		throw new Error('Could not pick web address', { cause: error });
	}
	return freeSlug(title, new Set((data ?? []).map((row) => row.slug)));
}
