import type { Db } from '#shared/supabase/client.ts';
import type { ForumDetails } from './types';

/**
 * One active forum by slug, or null if it does not exist or is inactive
 * (RLS hides inactive forums, so both look the same to visitors).
 */
export async function loadForum(db: Db, slug: string): Promise<ForumDetails | null> {
	const { data, error } = await db
		.from('forums')
		.select('slug, name, description')
		.eq('slug', slug)
		.maybeSingle();

	if (error) {
		// Details go to the server log only; the visitor sees the generic error page.
		throw new Error(`Could not load forum: ${error.code} ${error.message}`, { cause: error });
	}

	return data;
}
