import type { Db } from '#shared/supabase/client.ts';

/**
 * Subscribes the signed-in user to an active forum (idempotent). False for an unknown
 * or inactive forum. Throws on a database error.
 */
export async function followForum(db: Db, slug: string, source: string): Promise<boolean> {
	const { data, error } = await db.rpc('follow_forum', { forum_slug: slug, member_source: source });
	if (error) {
		throw new Error(`Could not follow forum: ${error.code} ${error.message}`, { cause: error });
	}
	return data;
}

/** Unsubscribes the signed-in user from a forum. False for an unknown or inactive forum. */
export async function unfollowForum(db: Db, slug: string): Promise<boolean> {
	const { data, error } = await db.rpc('unfollow_forum', { forum_slug: slug });
	if (error) {
		throw new Error(`Could not unfollow forum: ${error.code} ${error.message}`, { cause: error });
	}
	return data;
}
