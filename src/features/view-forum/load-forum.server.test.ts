import { describe, expect, it } from 'vitest';
import type { Db } from '#shared/supabase/client.ts';
import { loadForum } from './load-forum.server';

/** A stand-in for db.from('forums').select(...).eq(...).maybeSingle() resolving to `result`. */
function dbReturning(result: { data: unknown; error: unknown }): Db {
	return {
		from: () => ({
			select: () => ({ eq: () => ({ maybeSingle: () => Promise.resolve(result) }) })
		})
	} as unknown as Db;
}

describe('loadForum', () => {
	it('returns the forum', async () => {
		const forum = { slug: 'ksuitf', name: 'KSU IT-Forum', description: 'Om forumet' };
		await expect(loadForum(dbReturning({ data: forum, error: null }), 'ksuitf')).resolves.toEqual(
			forum
		);
	});

	it('returns null when the forum does not exist or is inactive', async () => {
		await expect(loadForum(dbReturning({ data: null, error: null }), 'nope')).resolves.toBeNull();
	});

	it('fails when the database errors', async () => {
		const db = dbReturning({
			data: null,
			error: { code: 'PGRST000', message: 'connection refused' }
		});
		await expect(loadForum(db, 'ksuitf')).rejects.toThrow(
			'Could not load forum: PGRST000 connection refused'
		);
	});
});
