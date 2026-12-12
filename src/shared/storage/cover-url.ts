export const COVER_BUCKET = 'event-covers';

/** Public URL of a stored cover image, built only from the stored object path. */
export function coverImageUrl(supabaseUrl: string, path: string): string {
	const encoded = path.split('/').map(encodeURIComponent).join('/');
	return `${supabaseUrl}/storage/v1/object/public/${COVER_BUCKET}/${encoded}`;
}
