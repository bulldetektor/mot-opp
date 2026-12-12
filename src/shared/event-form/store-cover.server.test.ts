import { afterEach, describe, expect, it, vi } from 'vitest';
import { COVER_BUCKET } from '#shared/storage/cover-url.ts';
import { fakeDb } from '#shared/testing/fake-db.ts';
import { removeCover, storeCover } from './store-cover.server';

const forumId = '11111111-1111-4111-8111-111111111111';
const eventId = '22222222-2222-4222-8222-222222222222';
const file = new File([new Uint8Array([1, 2, 3])], 'bilde.webp', { type: 'image/webp' });

afterEach(() => vi.restoreAllMocks());

describe('storeCover', () => {
	it('uploads to <forumId>/<eventId>/<uuid>.<ext> with the checked content type', async () => {
		const { db, storage } = fakeDb();
		const path = await storeCover(db, forumId, eventId, file, 'webp', 'image/webp');
		expect(path).toMatch(
			new RegExp(
				`^${forumId}/${eventId}/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[0-9a-f]{4}-[0-9a-f]{12}\\.webp$`
			)
		);
		expect(storage).toHaveLength(1);
		expect(storage[0]).toMatchObject({ bucket: COVER_BUCKET, method: 'upload' });
		expect(storage[0].args[0]).toBe(path);
		expect(storage[0].args[1]).toBe(file);
		expect(storage[0].args[2]).toMatchObject({ contentType: 'image/webp', upsert: false });
	});

	it('uses a new name for every upload', async () => {
		const { db } = fakeDb();
		const a = await storeCover(db, forumId, eventId, file, 'png', 'image/png');
		const b = await storeCover(db, forumId, eventId, file, 'png', 'image/png');
		expect(a).not.toBe(b);
	});

	it('throws when the upload is refused', async () => {
		const { db } = fakeDb({ upload: () => ({ data: null, error: { message: 'denied' } }) });
		await expect(storeCover(db, forumId, eventId, file, 'png', 'image/png')).rejects.toThrow(
			'Could not store cover'
		);
	});
});

describe('removeCover', () => {
	it('removes the object', async () => {
		const { db, storage } = fakeDb();
		await removeCover(db, 'a/b/c.png');
		expect(storage).toEqual([{ bucket: COVER_BUCKET, method: 'remove', args: [['a/b/c.png']] }]);
	});

	it('logs and never throws when removal fails', async () => {
		const log = vi.spyOn(console, 'error').mockImplementation(() => {});
		const refused = fakeDb({ remove: () => ({ data: null, error: { message: 'denied' } }) });
		await expect(removeCover(refused.db, 'a/b/c.png')).resolves.toBeUndefined();
		const broken = fakeDb({
			remove: () => {
				throw new Error('network');
			}
		});
		await expect(removeCover(broken.db, 'a/b/c.png')).resolves.toBeUndefined();
		expect(log).toHaveBeenCalledTimes(2);
	});
});
