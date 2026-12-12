import { eventDbError } from '#shared/event-form/db-errors.ts';
import { slugify } from '#shared/event-form/slugify.ts';
import { eventColumns } from '#shared/event-form/event-columns.ts';
import { removeCover, storeCover } from '#shared/event-form/store-cover.server.ts';
import type { CoverUpload, EventFormErrors, EventInput } from '#shared/event-form/types.ts';
import type { Db } from '#shared/supabase/client.ts';

/**
 * Registers a meeting that has already taken place: published at once, flagged
 * historical, with the actual turnout. The cover is stored first, under the new id,
 * and removed again if the insert fails.
 */
export async function createHistoricalEvent(
	db: Db,
	forumId: string,
	input: EventInput,
	cover: CoverUpload | null
): Promise<{ ok: true; id: string } | { ok: false; errors: EventFormErrors }> {
	const id = crypto.randomUUID();
	const coverPath = cover
		? await storeCover(db, forumId, id, cover.file, cover.ext, cover.contentType)
		: null;

	const { error } = await db.from('events').insert({
		id,
		forum_id: forumId,
		slug: slugify(input.title), // TODO(task 3): pickSlug
		...eventColumns(input),
		status: 'published',
		is_historical: true,
		cover_image_path: coverPath,
		cover_image_alt: coverPath ? input.coverAlt : null
	});
	if (error) {
		if (coverPath) await removeCover(db, coverPath);
		const errors = eventDbError(error);
		if (errors) return { ok: false, errors };
		console.error(`Could not record meeting: ${error.code ?? ''} ${error.message ?? ''}`);
		throw new Error('Could not record meeting', { cause: error });
	}
	return { ok: true, id };
}
