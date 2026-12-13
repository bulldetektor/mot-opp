import { afterEach, describe, expect, it, vi } from 'vitest';
import { argsOf, fakeDb } from '#shared/testing/fake-db.ts';
import { pickSlug } from './pick-slug.server.ts';

const forumId = '11111111-1111-4111-8111-111111111111';

afterEach(() => vi.restoreAllMocks());

describe('pickSlug', () => {
	it("reads the forum's addresses and returns a free one", async () => {
		const { db, queries } = fakeDb({
			query: () => ({ data: [{ slug: 'julemote' }, { slug: 'julemote-2' }], error: null })
		});
		await expect(pickSlug(db, forumId, 'Julemøte')).resolves.toBe('julemote-3');
		const call = queries[0];
		expect(call.table).toBe('events');
		expect(argsOf(call, 'select')).toEqual(['slug']);
		expect(call.ops).toContainEqual({ name: 'eq', args: ['forum_id', forumId] });
		expect(call.ops.some((op) => op.name === 'neq')).toBe(false);
	});

	it('leaves out the meeting being renamed', async () => {
		const { db, queries } = fakeDb({ query: () => ({ data: [], error: null }) });
		await pickSlug(db, forumId, 'Julemøte', 'abc');
		expect(queries[0].ops).toContainEqual({ name: 'neq', args: ['id', 'abc'] });
	});

	it('throws when the addresses cannot be read', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const { db } = fakeDb({ query: () => ({ data: null, error: { code: 'X', message: 'down' } }) });
		await expect(pickSlug(db, forumId, 'Julemøte')).rejects.toThrow('Could not pick web address');
	});
});
