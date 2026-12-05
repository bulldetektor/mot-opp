import type { Db } from '#shared/supabase/client.ts';

/** Whether `userId` is currently subscribed to the forum `slug` (one own-row query). */
export async function isFollowing(db: Db, userId: string, slug: string): Promise<boolean> {
	const { data, error } = await db
		.from('forum_memberships')
		.select('status, forums!inner(slug)')
		.eq('profile_id', userId)
		.eq('forums.slug', slug)
		.maybeSingle();
	if (error) {
		throw new Error(`Could not load membership: ${error.code} ${error.message}`, { cause: error });
	}
	return data?.status === 'subscribed';
}
