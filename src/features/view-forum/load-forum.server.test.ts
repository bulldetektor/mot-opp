import { describe, expect, it, vi } from 'vitest';
import type { Db } from '#shared/supabase/client.ts';
import { loadForumPage } from './load-forum.server';

const now = new Date('2026-06-01T12:00:00Z');

/** A stand-in for db.from('forums').select(...).eq(...).maybeSingle() resolving to `result`. */
function dbReturning(
	result: { data: unknown; error: unknown },
	rpc: unknown = vi.fn().mockResolvedValue({ data: [], error: null })
): Db {
	const builder = {
		select: () => builder,
		eq: () => builder,
		in: () => builder,
		maybeSingle: () => Promise.resolve(result)
	};
	return { from: () => builder, rpc } as unknown as Db;
}

describe('loadForumPage', () => {
	it('filters the embedded meetings to published and cancelled explicitly', async () => {
		const inCalls: unknown[][] = [];
		const builder = {
			select: () => builder,
			eq: () => builder,
			in: (...args: unknown[]) => {
				inCalls.push(args);
				return builder;
			},
			maybeSingle: () => Promise.resolve({ data: null, error: null })
		};
		const db = { from: () => builder } as unknown as Db;
		await loadForumPage(db, 'ksuitf', now);
		expect(inCalls).toContainEqual(['events.status', ['published', 'cancelled']]);
	});

	it('returns the forum with its meetings split into upcoming and past', async () => {
		const forum = { slug: 'ksuitf', name: 'KSU IT-Forum', description: 'Om forumet' };
		const events = [
			{
				id: 'e1',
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

	it('loads the RSVP counts once for all meetings and labels them', async () => {
		const rpc = vi.fn().mockResolvedValue({ data: [{ event_id: 'e1', going: 2 }], error: null });
		const event = (id: string) => ({
			id,
			slug: id,
			title: id,
			starts_at: '2026-07-01T17:00:00Z',
			ends_at: '2026-07-01T19:00:00Z',
			venue_name: '',
			status: 'published',
			is_historical: false,
			manual_attendee_count: null
		});
		const forum = { slug: 'ksuitf', name: 'KSU IT-Forum', description: '' };
		const page = await loadForumPage(
			dbReturning({ data: { ...forum, events: [event('e1'), event('e2')] }, error: null }, rpc),
			'ksuitf',
			now
		);
		expect(rpc).toHaveBeenCalledTimes(1);
		expect(rpc).toHaveBeenCalledWith('event_rsvp_counts', { p_event_ids: ['e1', 'e2'] });
		expect(page?.upcoming.map((e) => e.countLabel)).toEqual(['2 påmeldte', 'Ingen påmeldte ennå']);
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
