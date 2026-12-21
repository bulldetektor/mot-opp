import { describe, expect, it } from 'vitest';
import { argsOf, fakeDb } from '#shared/testing/fake-db.ts';
import { listMyRsvps } from './list-my-rsvps.server';

const now = new Date('2026-06-15T12:00:00Z');

function row(slug: string, startsAt: string, endsAt: string, status = 'published') {
	return {
		events: {
			slug,
			title: `Møte ${slug}`,
			starts_at: startsAt,
			ends_at: endsAt,
			status,
			forums: { slug: 'ksuitf', name: 'KSU IT-Forum' }
		}
	};
}

function dbReturning(data: unknown, error: unknown = null) {
	return fakeDb({ query: () => ({ data, error }) });
}

describe('listMyRsvps', () => {
	it('splits on the end time, upcoming soonest first and past newest first', async () => {
		const { db, queries } = dbReturning([
			row('later', '2026-08-01T17:00:00Z', '2026-08-01T19:00:00Z'),
			row('old', '2026-01-01T17:00:00Z', '2026-01-01T19:00:00Z'),
			row('running', '2026-06-15T11:00:00Z', '2026-06-15T13:00:00Z'),
			row('recent', '2026-05-01T17:00:00Z', '2026-05-01T19:00:00Z')
		]);
		const { upcoming, past } = await listMyRsvps(db, 'u1', now);
		expect(upcoming.map((m) => m.eventSlug)).toEqual(['running', 'later']);
		expect(past.map((m) => m.eventSlug)).toEqual(['recent', 'old']);
		expect(upcoming[0]).toEqual({
			forumSlug: 'ksuitf',
			forumName: 'KSU IT-Forum',
			eventSlug: 'running',
			title: 'Møte running',
			startsAt: '2026-06-15T11:00:00Z',
			endsAt: '2026-06-15T13:00:00Z',
			cancelled: false
		});
		expect(queries[0].table).toBe('rsvps');
		expect(argsOf(queries[0], 'eq')).toEqual(['profile_id', 'u1']);
	});

	it('only asks for going responses', async () => {
		const { db, queries } = dbReturning([]);
		await listMyRsvps(db, 'u1', now);
		const eqs = queries[0].ops.filter((op) => op.name === 'eq').map((op) => op.args);
		expect(eqs).toContainEqual(['response', 'going']);
	});

	it('drops rows whose event is hidden or not published', async () => {
		const { db } = dbReturning([
			{ events: null },
			row('draft', '2026-08-01T17:00:00Z', '2026-08-01T19:00:00Z', 'draft'),
			row('ok', '2026-08-02T17:00:00Z', '2026-08-02T19:00:00Z')
		]);
		const { upcoming, past } = await listMyRsvps(db, 'u1', now);
		expect(upcoming.map((m) => m.eventSlug)).toEqual(['ok']);
		expect(past).toEqual([]);
	});

	it('flags cancelled meetings', async () => {
		const { db } = dbReturning([
			row('off', '2026-08-01T17:00:00Z', '2026-08-01T19:00:00Z', 'cancelled')
		]);
		const { upcoming } = await listMyRsvps(db, 'u1', now);
		expect(upcoming[0].cancelled).toBe(true);
	});

	it('throws when the query fails', async () => {
		const { db } = dbReturning(null, { code: 'PGRST000', message: 'down' });
		await expect(listMyRsvps(db, 'u1', now)).rejects.toThrow('Could not load RSVPs');
	});
});
