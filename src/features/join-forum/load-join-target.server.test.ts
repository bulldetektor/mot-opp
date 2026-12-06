import { describe, expect, it } from 'vitest';
import type { Db } from '#shared/supabase/client.ts';
import { loadJoinTarget } from './load-join-target.server';

/** A stand-in for db.from('forums').select(...).eq(...).maybeSingle() resolving to `result`. */
function dbReturning(result: { data: unknown; error: unknown }): Db {
	return {
		from: () => ({
			select: () => ({ eq: () => ({ maybeSingle: () => Promise.resolve(result) }) })
		})
	} as unknown as Db;
}

describe('loadJoinTarget', () => {
	it('returns slug and name of an active forum', async () => {
		const forum = { slug: 'ksuitf', name: 'KSU IT-Forum' };
		await expect(
			loadJoinTarget(dbReturning({ data: forum, error: null }), 'ksuitf')
		).resolves.toEqual(forum);
	});

	it('returns null for an unknown or inactive forum', async () => {
		await expect(
			loadJoinTarget(dbReturning({ data: null, error: null }), 'arkivert')
		).resolves.toBeNull();
	});

	it('fails when the database errors', async () => {
		const db = dbReturning({ data: null, error: { code: 'PGRST000', message: 'down' } });
		await expect(loadJoinTarget(db, 'ksuitf')).rejects.toThrow('Could not load forum');
	});
});
