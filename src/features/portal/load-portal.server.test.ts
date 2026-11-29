import { describe, expect, it } from 'vitest';
import type { Db } from '#shared/supabase/client.ts';
import { loadPortal } from './load-portal.server';

/** A stand-in for db.from('forums').select(...).order(...) resolving to `result`. */
function dbReturning(result: { data: unknown; error: unknown }): Db {
	return {
		from: () => ({ select: () => ({ order: () => Promise.resolve(result) }) })
	} as unknown as Db;
}

describe('loadPortal', () => {
	it('returns the forums from the database', async () => {
		const forums = [{ slug: 'ksuitf', name: 'KSU IT-Forum', description: 'Om forumet' }];
		await expect(loadPortal(dbReturning({ data: forums, error: null }))).resolves.toEqual({
			forums
		});
	});

	it('fails instead of showing an empty list when the database errors', async () => {
		const db = dbReturning({
			data: null,
			error: { code: 'PGRST000', message: 'connection refused' }
		});
		await expect(loadPortal(db)).rejects.toThrow(
			'Could not load forums: PGRST000 connection refused'
		);
	});
});
