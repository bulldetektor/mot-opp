import type { Db } from '#shared/supabase/client.ts';

/** The active forum a person can join, or null if it does not exist or is inactive (RLS hides those). */
export async function loadJoinTarget(
	db: Db,
	slug: string
): Promise<{ slug: string; name: string } | null> {
	const { data, error } = await db
		.from('forums')
		.select('slug, name')
		.eq('slug', slug)
		.maybeSingle();
	if (error) {
		throw new Error(`Could not load forum: ${error.code} ${error.message}`, { cause: error });
	}
	return data;
}
