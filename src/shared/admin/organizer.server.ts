import { error } from '@sveltejs/kit';
import type { Db } from '#shared/supabase/client.ts';

export type OrganizerForum = { id: string; slug: string; name: string };

/** Membership roles that may use the admin area of a forum. */
export const ADMIN_ROLES: ReadonlySet<string> = new Set(['organizer', 'owner']);

const loadError = (cause: { code: string; message: string }) =>
	new Error(`Could not load forum: ${cause.code} ${cause.message}`, { cause });

/**
 * The forum `slug` when the caller organizes it, else null. The forum must be visible
 * to the caller (RLS hides inactive forums, so those are null too) and the caller's
 * own membership must have role organizer or owner; membership status is ignored.
 * The database enforces the same rule (is_forum_organizer) on every write.
 */
export async function loadOrganizerForum(
	db: Db,
	userId: string | null,
	slug: string
): Promise<OrganizerForum | null> {
	if (!userId) return null;
	const forum = await db.from('forums').select('id, slug, name').eq('slug', slug).maybeSingle();
	if (forum.error) throw loadError(forum.error);
	if (!forum.data) return null;

	const membership = await db
		.from('forum_memberships')
		.select('role')
		.eq('forum_id', forum.data.id)
		.eq('profile_id', userId)
		.maybeSingle();
	if (membership.error) throw loadError(membership.error);
	if (!membership.data || !ADMIN_ROLES.has(membership.data.role)) return null;
	const { id, slug: forumSlug, name } = forum.data;
	return { id, slug: forumSlug, name };
}

/**
 * The guard for /admin/[forum] loads and actions: the organized forum, or a 404 for
 * everyone else (anon, members, organizers of another forum) so the area stays hidden.
 */
export async function requireOrganizerForum(
	locals: Pick<App.Locals, 'db' | 'user'>,
	slug: string
): Promise<OrganizerForum> {
	const forum = await loadOrganizerForum(locals.db, locals.user?.id ?? null, slug);
	if (!forum) error(404);
	return forum;
}
