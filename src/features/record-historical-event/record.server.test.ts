import { afterEach, describe, expect, it, vi } from 'vitest';
import { eventColumns } from '#shared/event-form/event-columns.ts';
import type { CoverUpload, EventInput } from '#shared/event-form/types.ts';
import { argsOf, fakeDb, uses, type QueryCall, type Result } from '#shared/testing/fake-db.ts';
import { createHistoricalEvent } from './record.server';

const forumId = '11111111-1111-4111-8111-111111111111';

const input: EventInput = {
	title: 'Årsmøtet 2024',
	startsAt: '2024-03-14T17:00:00.000Z',
	endsAt: '2024-03-14T19:00:00.000Z',
	venueName: 'Biblioteket',
	venueAddress: 'Kaibakken 1',
	venuePostalCode: '6509',
	venueCity: 'Kristiansund',
	directions: '',
	mapUrl: null,
	description: { type: 'doc', content: [{ type: 'paragraph' }] },
	coverAlt: '',
	removeCover: false,
	attendeeCount: 41
};

const cover: CoverUpload = {
	file: new File([new Uint8Array([1])], 'b.webp', { type: 'image/webp' }),
	ext: 'webp',
	contentType: 'image/webp'
};

/** Addresses are read freely; every write gets `result`. */
const writes = (result: Result) => (call: QueryCall) =>
	uses(call, 'insert') ? result : { data: [], error: null };

afterEach(() => vi.restoreAllMocks());

describe('createHistoricalEvent', () => {
	it('inserts a published historical meeting with the turnout', async () => {
		const { db, queries } = fakeDb();
		const result = await createHistoricalEvent(db, forumId, input, null);
		const call = queries.find((q) => q.table === 'events' && uses(q, 'insert'));
		const values = argsOf(call, 'insert')?.[0] as Record<string, unknown>;
		expect(values).toMatchObject({
			...eventColumns(input),
			forum_id: forumId,
			slug: 'arsmotet-2024',
			status: 'published',
			is_historical: true,
			manual_attendee_count: 41,
			cover_image_path: null
		});
		expect(result).toEqual({ ok: true, id: values.id });
	});

	it('maps a taken address to the form error and removes the uploaded cover', async () => {
		const { db, storage } = fakeDb({
			query: writes({ data: null, error: { code: '23505', message: 'duplicate key' } })
		});
		const result = await createHistoricalEvent(db, forumId, { ...input, coverAlt: 'Salen' }, cover);
		expect(result).toEqual({
			ok: false,
			errors: { form: 'Nettadressen er allerede i bruk i dette forumet.' }
		});
		const uploaded = storage[0].args[0] as string;
		expect(storage[1]).toMatchObject({ method: 'remove', args: [[uploaded]] });
	});

	it('retries once with a fresh address on a unique violation', async () => {
		let inserts = 0;
		let selects = 0;
		const { db, queries } = fakeDb({
			query: (call) => {
				if (uses(call, 'select'))
					return { data: ++selects === 1 ? [] : [{ slug: 'arsmotet-2024' }], error: null };
				return ++inserts === 1
					? { data: null, error: { code: '23505', message: 'duplicate key' } }
					: { data: null, error: null };
			}
		});
		const result = await createHistoricalEvent(db, forumId, input, null);
		expect(result.ok).toBe(true);
		const slugs = queries
			.filter((q) => uses(q, 'insert'))
			.map((q) => (argsOf(q, 'insert')?.[0] as { slug: string }).slug);
		expect(slugs).toEqual(['arsmotet-2024', 'arsmotet-2024-2']);
	});

	it('throws on an unexpected database error', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const { db } = fakeDb({
			query: writes({ data: null, error: { code: '42501', message: 'permission denied' } })
		});
		await expect(createHistoricalEvent(db, forumId, input, null)).rejects.toThrow(
			'Could not record meeting'
		);
	});
});
