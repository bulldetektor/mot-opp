import { COVER_BUCKET } from '#shared/storage/cover-url.ts';
import type { Db } from '#shared/supabase/client.ts';

/**
 * Uploads a checked cover image with the caller's session (Storage RLS allows it only
 * under the caller's own forum folder) and returns its object path
 * `<forumId>/<eventId>/<uuid>.<ext>`. Every upload gets a new name, so the public URL
 * can be cached for good and a replaced image never shows up stale.
 */
export async function storeCover(
	db: Db,
	forumId: string,
	eventId: string,
	file: File,
	ext: string,
	contentType: string
): Promise<string> {
	const path = `${forumId}/${eventId}/${crypto.randomUUID()}.${ext}`;
	const { error } = await db.storage
		.from(COVER_BUCKET)
		.upload(path, file, { contentType, upsert: false, cacheControl: '31536000' });
	if (error) throw new Error(`Could not store cover: ${error.message}`, { cause: error });
	return path;
}

/** Removes a stored cover. Logs and never throws: an orphaned object is harmless. */
export async function removeCover(db: Db, path: string): Promise<void> {
	try {
		const { error } = await db.storage.from(COVER_BUCKET).remove([path]);
		if (error) console.error(`Could not remove cover ${path}: ${error.message}`);
	} catch (cause) {
		console.error(`Could not remove cover ${path}:`, cause);
	}
}
