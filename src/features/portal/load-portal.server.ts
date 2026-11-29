import type { Db } from '#shared/supabase/client.ts';
import type { ForumSummary } from './types';

/**
 * Active forums for the front page, ordered by name. RLS hides inactive forums.
 * A database error is thrown (rendered as the error page), never shown as an empty list.
 */
export async function loadPortal(db: Db): Promise<{ forums: ForumSummary[] }> {
	const { data, error } = await db.from('forums').select('slug, name, description').order('name');

	if (error) {
		// Details go to the server log only; the visitor sees the generic error page.
		throw new Error(`Could not load forums: ${error.code} ${error.message}`, { cause: error });
	}

	return { forums: data };
}
