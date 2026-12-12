import { describe, expect, it } from 'vitest';
import { argsOf, fakeDb, type QueryCall, type Result } from '#shared/testing/fake-db.ts';
import { loadOrganizerForum } from './organizer.server';

const forum = { id: 'f1', slug: 'ksuitf', name: 'KSU IT-Forum' };

function dbWith(forumResult: Result, membership: Result) {
	return fakeDb({
		query: (call: QueryCall) => (call.table === 'forums' ? forumResult : membership)
	});
}

describe('loadOrganizerForum', () => {
	it('returns null without asking the database when nobody is signed in', async () => {
		const { db, queries } = dbWith({ data: forum, error: null }, { data: null, error: null });
		await expect(loadOrganizerForum(db, null, 'ksuitf')).resolves.toBeNull();
		expect(queries).toEqual([]);
	});

	it('returns null for an unknown (or inactive) forum', async () => {
		const { db } = dbWith({ data: null, error: null }, { data: null, error: null });
		await expect(loadOrganizerForum(db, 'u1', 'finnes-ikke')).resolves.toBeNull();
	});

	it('returns null for a plain member and for someone without a membership', async () => {
		const member = dbWith({ data: forum, error: null }, { data: { role: 'member' }, error: null });
		await expect(loadOrganizerForum(member.db, 'u1', 'ksuitf')).resolves.toBeNull();
		const stranger = dbWith({ data: forum, error: null }, { data: null, error: null });
		await expect(loadOrganizerForum(stranger.db, 'u1', 'ksuitf')).resolves.toBeNull();
	});

	it('returns the forum for an organizer or owner, checking their own membership', async () => {
		for (const role of ['organizer', 'owner']) {
			const { db, queries } = dbWith({ data: forum, error: null }, { data: { role }, error: null });
			await expect(loadOrganizerForum(db, 'u1', 'ksuitf')).resolves.toEqual(forum);
			expect(argsOf(queries[0], 'eq')).toEqual(['slug', 'ksuitf']);
			const membership = queries[1];
			expect(membership.table).toBe('forum_memberships');
			expect(membership.ops).toContainEqual({ name: 'eq', args: ['forum_id', 'f1'] });
			expect(membership.ops).toContainEqual({ name: 'eq', args: ['profile_id', 'u1'] });
		}
	});

	it('throws when a query fails', async () => {
		const { db } = dbWith(
			{ data: null, error: { code: 'PGRST000', message: 'down' } },
			{ data: null, error: null }
		);
		await expect(loadOrganizerForum(db, 'u1', 'ksuitf')).rejects.toThrow('Could not load forum');
	});
});
