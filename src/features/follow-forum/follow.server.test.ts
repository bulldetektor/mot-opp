import { describe, expect, it, vi } from 'vitest';
import type { Db } from '#shared/supabase/client.ts';
import { followForum, unfollowForum } from './follow.server';

function dbRpc(result: { data: unknown; error: unknown }) {
	const rpc = vi.fn().mockResolvedValue(result);
	return { db: { rpc } as unknown as Db, rpc };
}

describe('followForum', () => {
	it('calls follow_forum with slug and source and returns the answer', async () => {
		const { db, rpc } = dbRpc({ data: true, error: null });
		await expect(followForum(db, 'ksuitf', 'qr')).resolves.toBe(true);
		expect(rpc).toHaveBeenCalledWith('follow_forum', { forum_slug: 'ksuitf', member_source: 'qr' });
	});

	it('passes false through for an unknown forum', async () => {
		const { db } = dbRpc({ data: false, error: null });
		await expect(followForum(db, 'arkivert', 'signup')).resolves.toBe(false);
	});

	it('throws when the rpc fails', async () => {
		const { db } = dbRpc({ data: null, error: { code: 'PGRST000', message: 'down' } });
		await expect(followForum(db, 'ksuitf', 'signup')).rejects.toThrow('Could not follow forum');
	});
});

describe('unfollowForum', () => {
	it('calls unfollow_forum with the slug and returns the answer', async () => {
		const { db, rpc } = dbRpc({ data: true, error: null });
		await expect(unfollowForum(db, 'ksuitf')).resolves.toBe(true);
		expect(rpc).toHaveBeenCalledWith('unfollow_forum', { forum_slug: 'ksuitf' });
	});

	it('passes false through', async () => {
		const { db } = dbRpc({ data: false, error: null });
		await expect(unfollowForum(db, 'nope')).resolves.toBe(false);
	});

	it('throws when the rpc fails', async () => {
		const { db } = dbRpc({ data: null, error: { code: 'PGRST000', message: 'down' } });
		await expect(unfollowForum(db, 'ksuitf')).rejects.toThrow('Could not unfollow forum');
	});
});
