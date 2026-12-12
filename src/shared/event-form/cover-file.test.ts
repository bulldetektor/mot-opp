import { describe, expect, it } from 'vitest';
import { checkCoverFile } from './cover-file';

function file(bytes: number[] | Uint8Array, name: string, type = ''): File {
	return new File([new Uint8Array(bytes)], name, { type });
}

describe('checkCoverFile', () => {
	it('accepts PNG', async () => {
		const png = file([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0], 'a.png');
		expect(await checkCoverFile(png)).toEqual({ ok: true, ext: 'png', contentType: 'image/png' });
	});

	it('accepts JPEG', async () => {
		const jpg = file([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0], 'a.jpg');
		expect(await checkCoverFile(jpg)).toEqual({ ok: true, ext: 'jpg', contentType: 'image/jpeg' });
	});

	it('accepts WebP', async () => {
		const bytes = [...'RIFF'].map((c) => c.charCodeAt(0));
		bytes.push(0, 0, 0, 0, ...[...'WEBP'].map((c) => c.charCodeAt(0)));
		expect(await checkCoverFile(file(bytes, 'a.webp'))).toEqual({
			ok: true,
			ext: 'webp',
			contentType: 'image/webp'
		});
	});

	it('rejects text renamed to .jpg', async () => {
		const text = new TextEncoder().encode('hello this is not an image');
		expect(await checkCoverFile(file(text, 'x.jpg', 'image/jpeg'))).toEqual({
			ok: false,
			error: 'Bildet må være JPEG, PNG eller WebP.'
		});
	});

	it('rejects files over 5 MB', async () => {
		const big = new Uint8Array(5_242_881);
		big.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
		expect(await checkCoverFile(file(big, 'big.png'))).toEqual({
			ok: false,
			error: 'Bildet kan være høyst 5 MB.'
		});
	});

	it('accepts exactly 5 MB', async () => {
		const edge = new Uint8Array(5_242_880);
		edge.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
		expect((await checkCoverFile(file(edge, 'edge.png'))).ok).toBe(true);
	});
});
