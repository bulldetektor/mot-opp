import type { Db } from '#shared/supabase/client.ts';
import type { ForumFollowing } from './types';

const loadError = (error: { code: string; message: string }) =>
	new Error(`Could not load forums: ${error.code} ${error.message}`, { cause: error });

/** All active forums by name, with whether `userId` currently follows each (RLS hides inactive forums). */
export async function listForumsWithFollowing(db: Db, userId: string): Promise<ForumFollowing[]> {
	const [forums, memberships] = await Promise.all([
		db.from('forums').select('id, slug, name').order('name'),
		db.from('forum_memberships').select('forum_id, status').eq('profile_id', userId)
	]);
	if (forums.error) throw loadError(forums.error);
	if (memberships.error) throw loadError(memberships.error);
	const subscribed = new Set(
		memberships.data.filter((m) => m.status === 'subscribed').map((m) => m.forum_id)
	);
	return forums.data.map(({ id, slug, name }) => ({ slug, name, following: subscribed.has(id) }));
}
