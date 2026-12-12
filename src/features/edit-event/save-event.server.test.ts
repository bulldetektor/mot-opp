import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CoverUpload, EventInput } from '#shared/event-form/types.ts';
import { argsOf, fakeDb, uses, type QueryCall, type Result } from '#shared/testing/fake-db.ts';
import { deleteEvent } from './delete-event.server';
import { createEvent, updateEvent } from './save-event.server';
import type { AdminEvent } from './types';

const forumId = '11111111-1111-4111-8111-111111111111';
const eventId = '22222222-2222-4222-8222-222222222222';

const input: EventInput = {
	title: 'Julemøte',
	slug: 'julemote',
	startsAt: '2027-01-14T17:00:00.000Z',
	endsAt: '2027-01-14T19:00:00.000Z',
	venueName: 'Biblioteket',
	venueAddress: 'Kaibakken 1',
	mapUrl: null,
	description: { type: 'doc', content: [{ type: 'paragraph' }] },
	coverAlt: '',
	removeCover: false,
	attendeeCount: null
};

const current: AdminEvent = {
	id: eventId,
	slug: 'julemote',
	title: 'Julemøte',
	startsAt: input.startsAt,
	endsAt: input.endsAt,
	status: 'draft',
	isHistorical: false,
	attendeeCount: null,
	publishedAt: null,
	venueName: 'Biblioteket',
	venueAddress: 'Kaibakken 1',
	mapUrl: null,
	description: input.description,
	coverPath: null,
	coverAlt: ''
};

const cover: CoverUpload = {
	file: new File([new Uint8Array([1])], 'b.webp', { type: 'image/webp' }),
	ext: 'webp',
	contentType: 'image/webp'
};

const uniqueViolation: Result = { data: null, error: { code: '23505', message: 'duplicate key' } };

function writeOf(queries: QueryCall[], name: 'insert' | 'update' | 'delete') {
	const call = queries.find((q) => q.table === 'events' && uses(q, name));
	return { call, values: argsOf(call, name)?.[0] as Record<string, unknown> | undefined };
}

afterEach(() => vi.restoreAllMocks());

describe('createEvent', () => {
	it('inserts a draft with a fresh id and never sets published_at', async () => {
		const { db, queries, storage } = fakeDb();
		const result = await createEvent(db, forumId, { ...input, attendeeCount: 7 }, null);
		expect(result.ok).toBe(true);
		const { values } = writeOf(queries, 'insert');
		expect(values).toMatchObject({
			forum_id: forumId,
			slug: 'julemote',
			title: 'Julemøte',
			starts_at: input.startsAt,
			ends_at: input.endsAt,
			venue_name: 'Biblioteket',
			venue_address: 'Kaibakken 1',
			map_url: null,
			description_json: input.description,
			status: 'draft',
			manual_attendee_count: 7,
			cover_image_path: null,
			cover_image_alt: null
		});
		expect(values).not.toHaveProperty('published_at');
		expect(values).not.toHaveProperty('is_historical');
		expect(values?.id).toMatch(/^[0-9a-f-]{36}$/);
		expect(result).toEqual({ ok: true, id: values?.id });
		expect(storage).toEqual([]);
	});

	it('uploads the cover under the new id before inserting', async () => {
		const { db, queries, storage } = fakeDb();
		const result = await createEvent(db, forumId, { ...input, coverAlt: 'Salen' }, cover);
		const { values } = writeOf(queries, 'insert');
		const path = storage[0].args[0] as string;
		expect(path.startsWith(`${forumId}/${values?.id as string}/`)).toBe(true);
		expect(values).toMatchObject({ cover_image_path: path, cover_image_alt: 'Salen' });
		expect(result.ok).toBe(true);
	});

	it('maps a taken slug to the slug error and removes the uploaded cover again', async () => {
		const { db, storage } = fakeDb({ query: () => uniqueViolation });
		const result = await createEvent(db, forumId, { ...input, coverAlt: 'Salen' }, cover);
		expect(result).toEqual({
			ok: false,
			errors: { slug: 'Adressen er allerede i bruk i dette forumet.' }
		});
		const uploaded = storage[0].args[0] as string;
		expect(storage[1]).toMatchObject({ method: 'remove', args: [[uploaded]] });
	});

	it('throws on an unexpected database error, after removing the uploaded cover', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const { db, storage } = fakeDb({
			query: () => ({ data: null, error: { code: '42501', message: 'permission denied' } })
		});
		await expect(createEvent(db, forumId, { ...input, coverAlt: 'Salen' }, cover)).rejects.toThrow(
			'Could not save meeting'
		);
		expect(storage.map((s) => s.method)).toEqual(['upload', 'remove']);
	});
});

describe('updateEvent', () => {
	const updated: Result = { data: [{ id: eventId }], error: null };

	it('updates the fields and leaves slug out when it did not change', async () => {
		const { db, queries } = fakeDb({ query: () => updated });
		const result = await updateEvent(db, forumId, current, { ...input, attendeeCount: 12 }, null);
		expect(result).toEqual({ ok: true });
		const { call, values } = writeOf(queries, 'update');
		expect(values).toEqual({
			title: 'Julemøte',
			starts_at: input.startsAt,
			ends_at: input.endsAt,
			venue_name: 'Biblioteket',
			venue_address: 'Kaibakken 1',
			map_url: null,
			description_json: input.description,
			manual_attendee_count: 12
		});
		expect(call?.ops).toContainEqual({ name: 'eq', args: ['id', eventId] });
		expect(call?.ops).toContainEqual({ name: 'eq', args: ['forum_id', forumId] });
	});

	it('sends the slug when it changed', async () => {
		const { db, queries } = fakeDb({ query: () => updated });
		await updateEvent(db, forumId, current, { ...input, slug: 'nytt-navn' }, null);
		expect(writeOf(queries, 'update').values).toMatchObject({ slug: 'nytt-navn' });
	});

	it('never sends fields organizers must not write', async () => {
		const { db, queries } = fakeDb({ query: () => updated });
		await updateEvent(db, forumId, current, input, null);
		const { values } = writeOf(queries, 'update');
		for (const key of ['id', 'forum_id', 'is_historical', 'published_at', 'status'])
			expect(values).not.toHaveProperty(key);
	});

	it('replaces the cover: upload, update, then remove the old object', async () => {
		const { db, queries, storage } = fakeDb({ query: () => updated });
		const withCover = {
			...current,
			coverPath: `${forumId}/${eventId}/old.png`,
			coverAlt: 'Gammel'
		};
		await updateEvent(db, forumId, withCover, { ...input, coverAlt: 'Ny' }, cover);
		const newPath = storage[0].args[0] as string;
		expect(newPath.startsWith(`${forumId}/${eventId}/`)).toBe(true);
		expect(writeOf(queries, 'update').values).toMatchObject({
			cover_image_path: newPath,
			cover_image_alt: 'Ny'
		});
		expect(storage[1]).toMatchObject({ method: 'remove', args: [[withCover.coverPath]] });
	});

	it('keeps the old object and removes the new upload when the update fails', async () => {
		const { db, storage } = fakeDb({ query: () => uniqueViolation });
		const withCover = {
			...current,
			coverPath: `${forumId}/${eventId}/old.png`,
			coverAlt: 'Gammel'
		};
		const result = await updateEvent(
			db,
			forumId,
			withCover,
			{ ...input, slug: 'opptatt', coverAlt: 'Ny' },
			cover
		);
		expect(result).toEqual({
			ok: false,
			errors: { slug: 'Adressen er allerede i bruk i dette forumet.' }
		});
		const newPath = storage[0].args[0] as string;
		expect(storage.slice(1)).toEqual([
			expect.objectContaining({ method: 'remove', args: [[newPath]] })
		]);
	});

	it('removes the cover when asked: clears the columns, then deletes the object', async () => {
		const { db, queries, storage } = fakeDb({ query: () => updated });
		const withCover = {
			...current,
			coverPath: `${forumId}/${eventId}/old.png`,
			coverAlt: 'Gammel'
		};
		await updateEvent(db, forumId, withCover, { ...input, removeCover: true }, null);
		expect(writeOf(queries, 'update').values).toMatchObject({
			cover_image_path: null,
			cover_image_alt: null
		});
		expect(storage).toEqual([
			expect.objectContaining({ method: 'remove', args: [[withCover.coverPath]] })
		]);
	});

	it('updates only the alt text when the cover stays', async () => {
		const { db, queries, storage } = fakeDb({ query: () => updated });
		const withCover = {
			...current,
			coverPath: `${forumId}/${eventId}/old.png`,
			coverAlt: 'Gammel'
		};
		await updateEvent(db, forumId, withCover, { ...input, coverAlt: 'Ny tekst' }, null);
		const { values } = writeOf(queries, 'update');
		expect(values).toMatchObject({ cover_image_alt: 'Ny tekst' });
		expect(values).not.toHaveProperty('cover_image_path');
		expect(storage).toEqual([]);
	});

	it('maps trigger refusals to form errors', async () => {
		const { db } = fakeDb({ query: () => ({ data: null, error: { message: 'slug is locked' } }) });
		const result = await updateEvent(db, forumId, current, { ...input, slug: 'annen' }, null);
		expect(result).toEqual({
			ok: false,
			errors: { slug: 'Adressen kan ikke endres etter at møtet er publisert.' }
		});
	});

	it('throws when no row was updated', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const { db } = fakeDb({ query: () => ({ data: [], error: null }) });
		await expect(updateEvent(db, forumId, current, input, null)).rejects.toThrow(
			'Could not save meeting'
		);
	});
});

describe('deleteEvent', () => {
	it('deletes the row in this forum only, then its cover object', async () => {
		const { db, queries, storage } = fakeDb({
			query: () => ({ data: [{ id: eventId }], error: null })
		});
		const withCover = {
			...current,
			coverPath: `${forumId}/${eventId}/old.png`,
			coverAlt: 'Gammel'
		};
		await expect(deleteEvent(db, forumId, withCover)).resolves.toBe(true);
		const { call } = writeOf(queries, 'delete');
		expect(call?.ops).toContainEqual({ name: 'eq', args: ['id', eventId] });
		expect(call?.ops).toContainEqual({ name: 'eq', args: ['forum_id', forumId] });
		expect(storage).toEqual([
			expect.objectContaining({ method: 'remove', args: [[withCover.coverPath]] })
		]);
	});

	it('returns false and keeps the cover when RLS refuses (no row deleted)', async () => {
		const { db, storage } = fakeDb({ query: () => ({ data: [], error: null }) });
		const withCover = {
			...current,
			coverPath: `${forumId}/${eventId}/old.png`,
			coverAlt: 'Gammel'
		};
		await expect(deleteEvent(db, forumId, withCover)).resolves.toBe(false);
		expect(storage).toEqual([]);
	});

	it('throws on a database error', async () => {
		const { db } = fakeDb({ query: () => ({ data: null, error: { code: 'X', message: 'down' } }) });
		await expect(deleteEvent(db, forumId, current)).rejects.toThrow('Could not delete meeting');
	});
});
