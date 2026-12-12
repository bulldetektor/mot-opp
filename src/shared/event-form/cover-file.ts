const MAX_BYTES = 5_242_880;

export type CoverCheck =
	{ ok: true; ext: 'jpg' | 'png' | 'webp'; contentType: string } | { ok: false; error: string };

function startsWith(bytes: Uint8Array, signature: number[], offset = 0): boolean {
	return signature.every((byte, i) => bytes[offset + i] === byte);
}

/** Checks a chosen cover image by its magic bytes (not its name or declared type) and size. */
export async function checkCoverFile(file: File): Promise<CoverCheck> {
	if (file.size > MAX_BYTES) return { ok: false, error: 'Bildet kan være høyst 5 MB.' };
	const head = new Uint8Array(await file.slice(0, 12).arrayBuffer());
	if (startsWith(head, [0xff, 0xd8, 0xff]))
		return { ok: true, ext: 'jpg', contentType: 'image/jpeg' };
	if (startsWith(head, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
		return { ok: true, ext: 'png', contentType: 'image/png' };
	if (startsWith(head, [0x52, 0x49, 0x46, 0x46]) && startsWith(head, [0x57, 0x45, 0x42, 0x50], 8))
		return { ok: true, ext: 'webp', contentType: 'image/webp' };
	return { ok: false, error: 'Bildet må være JPEG, PNG eller WebP.' };
}
