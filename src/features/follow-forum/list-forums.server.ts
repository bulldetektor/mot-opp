import { ADMIN_ROLES } from '#shared/admin/organizer.server.ts';
import type { Db } from '#shared/supabase/client.ts';
import type { ForumFollowing } from './types';

const loadError = (error: { code: string; message: string }) =>
	new Error(`Could not load forums: ${error.code} ${error.message}`, { cause: error });

/**
 * All active forums by name, with whether `userId` currently follows each and may
 * administer it (RLS hides inactive forums).
 */
export async function listForumsWithFollowing(db: Db, userId: string): Promise<ForumFollowing[]> {
	const [forums, memberships] = await Promise.all([
		db.from('forums').select('id, slug, name').order('name'),
		db.from('forum_memberships').select('forum_id, status, role').eq('profile_id', userId)
	]);
	if (forums.error) throw loadError(forums.error);
	if (memberships.error) throw loadError(memberships.error);
	const subscribed = new Set(
		memberships.data.filter((m) => m.status === 'subscribed').map((m) => m.forum_id)
	);
	// Same rule as is_forum_organizer: role decides, e-mail status does not.
	const organizes = new Set(
		memberships.data.filter((m) => ADMIN_ROLES.has(m.role)).map((m) => m.forum_id)
	);
	return forums.data.map(({ id, slug, name }) => ({
		slug,
		name,
		following: subscribed.has(id),
		canAdmin: organizes.has(id)
	}));
}
