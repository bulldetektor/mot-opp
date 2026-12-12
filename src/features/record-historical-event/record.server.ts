import { eventDbError } from '#shared/event-form/db-errors.ts';
import { pickSlug } from '#shared/event-form/pick-slug.server.ts';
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
	const firstSlug = await pickSlug(db, forumId, input.title);
	const id = crypto.randomUUID();
	const coverPath = cover
		? await storeCover(db, forumId, id, cover.file, cover.ext, cover.contentType)
		: null;

	const insert = (slug: string) =>
		db.from('events').insert({
			id,
			forum_id: forumId,
			slug,
			...eventColumns(input),
			status: 'published',
			is_historical: true,
			cover_image_path: coverPath,
			cover_image_alt: coverPath ? input.coverAlt : null
		});
	let { error } = await insert(firstSlug);
	// Someone may take the address between picking and inserting: pick again once.
	if (error?.code === '23505') ({ error } = await insert(await pickSlug(db, forumId, input.title)));
	if (error) {
		if (coverPath) await removeCover(db, coverPath);
		const errors = eventDbError(error);
		if (errors) return { ok: false, errors };
		console.error(`Could not record meeting: ${error.code ?? ''} ${error.message ?? ''}`);
		throw new Error('Could not record meeting', { cause: error });
	}
	return { ok: true, id };
}
