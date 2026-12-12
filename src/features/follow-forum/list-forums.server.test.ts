import { describe, expect, it, vi } from 'vitest';
import type { Db } from '#shared/supabase/client.ts';
import { listForumsWithFollowing } from './list-forums.server';

type Result = { data: unknown; error: unknown };

/** Stand-in for forums.select().order() and forum_memberships.select().eq(). */
function dbWith(forums: Result, memberships: Result) {
	const eq = vi.fn().mockResolvedValue(memberships);
	const from = vi.fn((table: string) => ({
		select: () => (table === 'forums' ? { order: () => Promise.resolve(forums) } : { eq })
	}));
	return { db: { from } as unknown as Db, eq };
}

const forums = [
	{ id: 'f1', slug: 'ksuitf', name: 'KSU IT-Forum' },
	{ id: 'f2', slug: 'testforum', name: 'Testforum' }
];

describe('listForumsWithFollowing', () => {
	it('marks only subscribed memberships as following', async () => {
		const { db, eq } = dbWith(
			{ data: forums, error: null },
			{ data: [{ forum_id: 'f1', status: 'subscribed', role: 'member' }], error: null }
		);
		await expect(listForumsWithFollowing(db, 'u1')).resolves.toEqual([
			{ slug: 'ksuitf', name: 'KSU IT-Forum', following: true, canAdmin: false },
			{ slug: 'testforum', name: 'Testforum', following: false, canAdmin: false }
		]);
		expect(eq).toHaveBeenCalledWith('profile_id', 'u1');
	});

	it('treats an unsubscribed membership as not following', async () => {
		const { db } = dbWith(
			{ data: forums, error: null },
			{ data: [{ forum_id: 'f1', status: 'unsubscribed', role: 'member' }], error: null }
		);
		const result = await listForumsWithFollowing(db, 'u1');
		expect(result.map((f) => f.following)).toEqual([false, false]);
	});

	it('lets organizers and owners administer, whatever their e-mail status', async () => {
		const { db } = dbWith(
			{ data: forums, error: null },
			{
				data: [
					{ forum_id: 'f1', status: 'unsubscribed', role: 'organizer' },
					{ forum_id: 'f2', status: 'subscribed', role: 'owner' }
				],
				error: null
			}
		);
		const result = await listForumsWithFollowing(db, 'u1');
		expect(result.map((f) => f.canAdmin)).toEqual([true, true]);
		expect(result.map((f) => f.following)).toEqual([false, true]);
	});

	it('throws when a query fails', async () => {
		const { db } = dbWith(
			{ data: null, error: { code: 'PGRST000', message: 'down' } },
			{ data: [], error: null }
		);
		await expect(listForumsWithFollowing(db, 'u1')).rejects.toThrow('Could not load forums');
	});
});
