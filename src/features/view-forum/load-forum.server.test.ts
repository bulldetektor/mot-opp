import { describe, expect, it } from 'vitest';
import type { Db } from '#shared/supabase/client.ts';
import { loadForumPage } from './load-forum.server';

const now = new Date('2026-06-01T12:00:00Z');

/** A stand-in for db.from('forums').select(...).eq(...).maybeSingle() resolving to `result`. */
function dbReturning(result: { data: unknown; error: unknown }): Db {
	return {
		from: () => ({
			select: () => ({ eq: () => ({ maybeSingle: () => Promise.resolve(result) }) })
		})
	} as unknown as Db;
}

describe('loadForumPage', () => {
	it('returns the forum with its meetings split into upcoming and past', async () => {
		const forum = { slug: 'ksuitf', name: 'KSU IT-Forum', description: 'Om forumet' };
		const events = [
			{
				slug: 'snart',
				title: 'Snart',
				starts_at: '2026-07-01T17:00:00Z',
				ends_at: '2026-07-01T19:00:00Z',
				venue_name: '',
				status: 'published',
				is_historical: false,
				manual_attendee_count: null
			}
		];
		const page = await loadForumPage(
			dbReturning({ data: { ...forum, events }, error: null }),
			'ksuitf',
			now
		);
		expect(page?.forum).toEqual(forum);
		expect(page?.upcoming.map((e) => e.slug)).toEqual(['snart']);
		expect(page?.past).toEqual([]);
	});

	it('returns null when the forum does not exist or is inactive', async () => {
		await expect(
			loadForumPage(dbReturning({ data: null, error: null }), 'nope', now)
		).resolves.toBeNull();
	});

	it('fails when the database errors', async () => {
		const db = dbReturning({
			data: null,
			error: { code: 'PGRST000', message: 'connection refused' }
		});
		await expect(loadForumPage(db, 'ksuitf', now)).rejects.toThrow(
			'Could not load forum: PGRST000 connection refused'
		);
	});
});
