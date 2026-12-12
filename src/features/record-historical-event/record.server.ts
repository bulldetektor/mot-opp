import { eventDbError } from '#shared/event-form/db-errors.ts';
import { removeCover, storeCover } from '#shared/event-form/store-cover.server.ts';
import type { EventFormErrors, EventInput } from '#shared/event-form/types.ts';
import type { Json } from '#shared/supabase/database.types.ts';
import type { Db } from '#shared/supabase/client.ts';

/** A cover image that passed the shared cover check, ready to store. */
export type CoverUpload = { file: File; ext: string; contentType: string };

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
		slug: input.slug,
		title: input.title,
		starts_at: input.startsAt,
		ends_at: input.endsAt,
		venue_name: input.venueName,
		venue_address: input.venueAddress,
		map_url: input.mapUrl,
		description_json: input.description as NonNullable<Json>,
		status: 'published',
		is_historical: true,
		manual_attendee_count: input.attendeeCount,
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
