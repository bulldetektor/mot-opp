/**
 * Browser only: scales an image down to at most `maxWidth` pixels wide before upload.
 * Images that are already narrow enough are returned untouched (never upscaled).
 * Encodes as WebP (quality 0.85); browsers that cannot encode WebP get JPEG.
 * If the image cannot be decoded, the original file is returned and the server
 * check decides.
 */
export async function downscale(file: File, maxWidth: number): Promise<File> {
	let bitmap: ImageBitmap;
	try {
		bitmap = await createImageBitmap(file);
	} catch {
		return file;
	}
	try {
		if (bitmap.width <= maxWidth) return file;
		const width = maxWidth;
		const height = Math.round((bitmap.height * maxWidth) / bitmap.width);
		const canvas = document.createElement('canvas');
		canvas.width = width;
		canvas.height = height;
		const context = canvas.getContext('2d');
		if (!context) return file;
		context.drawImage(bitmap, 0, 0, width, height);

		let blob = await toBlob(canvas, 'image/webp', 0.85);
		if (blob?.type !== 'image/webp') blob = await toBlob(canvas, 'image/jpeg', 0.85);
		if (!blob) return file;
		const ext = blob.type === 'image/webp' ? 'webp' : 'jpg';
		const base = file.name.replace(/\.[^.]*$/, '') || 'bilde';
		return new File([blob], `${base}.${ext}`, { type: blob.type });
	} finally {
		bitmap.close();
	}
}

function toBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
	return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}
