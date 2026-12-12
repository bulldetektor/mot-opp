import { afterEach, describe, expect, it, vi } from 'vitest';
import { argsOf, fakeDb, uses, type Result } from '#shared/testing/fake-db.ts';
import { publishEvent, unpublishEvent } from './publish.server';

const eventId = '22222222-2222-4222-8222-222222222222';

const updated: Result = { data: [{ id: eventId }], error: null };
const none: Result = { data: [], error: null };
const trigger = (message: string): Result => ({ data: null, error: { code: 'P0001', message } });

afterEach(() => vi.restoreAllMocks());

describe('publishEvent', () => {
	it('sends only the status, filtered by id', async () => {
		const { db, queries } = fakeDb({ query: () => updated });
		expect(await publishEvent(db, eventId)).toEqual({ ok: true });
		const call = queries.find((q) => q.table === 'events' && uses(q, 'update'));
		expect(argsOf(call, 'update')).toEqual([{ status: 'published' }]);
		expect(argsOf(call, 'eq')).toEqual(['id', eventId]);
	});

	it('reports a meeting that is gone', async () => {
		const { db } = fakeDb({ query: () => none });
		expect(await publishEvent(db, eventId)).toEqual({
			ok: false,
			errors: { form: 'Møtet finnes ikke lenger.' }
		});
	});

	it('throws on an unexpected database error', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const { db } = fakeDb({
			query: () => ({ data: null, error: { code: '42501', message: 'permission denied' } })
		});
		await expect(publishEvent(db, eventId)).rejects.toThrow('Could not change status');
	});
});

describe('unpublishEvent', () => {
	it('sends only the status draft, filtered by id', async () => {
		const { db, queries } = fakeDb({ query: () => updated });
		expect(await unpublishEvent(db, eventId)).toEqual({ ok: true });
		const call = queries.find((q) => q.table === 'events' && uses(q, 'update'));
		expect(argsOf(call, 'update')).toEqual([{ status: 'draft' }]);
		expect(argsOf(call, 'eq')).toEqual(['id', eventId]);
	});

	it('maps the refusal to its message', async () => {
		const { db } = fakeDb({ query: () => trigger('unpublish not allowed') });
		expect(await unpublishEvent(db, eventId)).toEqual({
			ok: false,
			errors: { form: 'Dette møtet kan ikke gjøres om til utkast.' }
		});
	});

	it('reports a meeting that is gone', async () => {
		const { db } = fakeDb({ query: () => none });
		expect(await unpublishEvent(db, eventId)).toEqual({
			ok: false,
			errors: { form: 'Møtet finnes ikke lenger.' }
		});
	});
});
