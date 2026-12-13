import { eventDbError } from '#shared/event-form/db-errors.ts';
import { pickSlug } from '#shared/event-form/pick-slug.server.ts';
import { eventColumns } from '#shared/event-form/event-columns.ts';
import { removeCover, storeCover } from '#shared/event-form/store-cover.server.ts';
import type { CoverUpload, EventFormErrors, EventInput } from '#shared/event-form/types.ts';
import type { TablesUpdate } from '#shared/supabase/database.types.ts';
import type { Db } from '#shared/supabase/client.ts';
import type { AdminEvent } from './types';

type DbError = { code?: string; message?: string };

/** A known refusal as form errors; anything else is a server error. */
function refused(error: DbError): { ok: false; errors: EventFormErrors } {
	const errors = eventDbError(error);
	if (errors) return { ok: false, errors };
	console.error(`Could not save meeting: ${error.code ?? ''} ${error.message ?? ''}`);
	throw new Error('Could not save meeting', { cause: error });
}

/**
 * Creates a draft meeting. The id is made here so the cover can be stored under it
 * first; if the insert fails, the uploaded cover is removed again.
 */
export async function createEvent(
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
			status: 'draft',
			cover_image_path: coverPath,
			cover_image_alt: coverPath ? input.coverAlt : null
		});
	let { error } = await insert(firstSlug);
	// Someone may take the address between picking and inserting: pick again once.
	if (error?.code === '23505') ({ error } = await insert(await pickSlug(db, forumId, input.title)));
	if (error) {
		if (coverPath) await removeCover(db, coverPath);
		return refused(error);
	}
	return { ok: true, id };
}

/**
 * Saves the edit form. A new cover is uploaded first and the old object removed only
 * after the row points at the new one; «Fjern bildet» clears the columns, then removes
 * the object.
 */
export async function updateEvent(
	db: Db,
	forumId: string,
	current: AdminEvent,
	input: EventInput,
	cover: CoverUpload | null
): Promise<{ ok: true } | { ok: false; errors: EventFormErrors }> {
	// The address follows the title only until the meeting is published. Picked before the
	// upload so a failing read cannot leave a cover behind.
	const retitled = current.publishedAt === null && input.title !== current.title;
	const firstSlug = retitled ? await pickSlug(db, forumId, input.title, current.id) : null;
	const newPath = cover
		? await storeCover(db, forumId, current.id, cover.file, cover.ext, cover.contentType)
		: null;

	const patch: TablesUpdate<'events'> = eventColumns(input);
	if (newPath) {
		patch.cover_image_path = newPath;
		patch.cover_image_alt = input.coverAlt;
	} else if (input.removeCover && current.coverPath) {
		patch.cover_image_path = null;
		patch.cover_image_alt = null;
	} else if (current.coverPath) {
		patch.cover_image_alt = input.coverAlt;
	}

	if (firstSlug) patch.slug = firstSlug;

	const save = () =>
		db
			.from('events')
			.update({ ...patch })
			.eq('id', current.id)
			.eq('forum_id', forumId)
			.select('id');
	let { data, error } = await save();
	if (retitled && error?.code === '23505') {
		patch.slug = await pickSlug(db, forumId, input.title, current.id);
		({ data, error } = await save());
	}
	if (error || !data || data.length === 0) {
		if (newPath) await removeCover(db, newPath);
		if (error) return refused(error);
		// Guarded and loaded a moment ago: the meeting is gone or RLS refused.
		console.error('Could not save meeting: no row updated');
		throw new Error('Could not save meeting');
	}

	const replaced = newPath !== null || patch.cover_image_path === null;
	if (replaced && current.coverPath) await removeCover(db, current.coverPath);
	return { ok: true };
}
