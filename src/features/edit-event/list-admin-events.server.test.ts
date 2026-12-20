import { describe, expect, it } from 'vitest';
import { argsOf, fakeDb } from '#shared/testing/fake-db.ts';
import { listAdminEvents } from './list-admin-events.server';
import { loadAdminEvent } from './load-admin-event.server';

const now = new Date('2026-12-12T12:00:00Z');

function row(slug: string, startsAt: string, endsAt: string, extra: Record<string, unknown> = {}) {
	return {
		id: `id-${slug}`,
		slug,
		title: `Møte ${slug}`,
		starts_at: startsAt,
		ends_at: endsAt,
		status: 'draft',
		is_historical: false,
		manual_attendee_count: null,
		published_at: null,
		venue_name: '',
		venue_address: '',
		venue_postal_code: '',
		venue_city: '',
		directions: '',
		map_url: null,
		description_json: { type: 'doc', content: [] },
		cover_image_path: null,
		cover_image_alt: null,
		...extra
	};
}

describe('listAdminEvents', () => {
	it('splits like the forum page: upcoming soonest first, past (ended) newest first', async () => {
		const rows = [
			row('later', '2027-02-01T17:00:00Z', '2027-02-01T19:00:00Z'),
			row('old', '2026-01-01T17:00:00Z', '2026-01-01T19:00:00Z'),
			row('running', '2026-12-12T11:00:00Z', '2026-12-12T13:00:00Z'),
			row('recent', '2026-11-01T17:00:00Z', '2026-11-01T19:00:00Z')
		];
		const { db, queries } = fakeDb({ query: () => ({ data: rows, error: null }) });
		const { upcoming, past } = await listAdminEvents(db, 'f1', now);
		expect(upcoming.map((e) => e.slug)).toEqual(['running', 'later']);
		expect(past.map((e) => e.slug)).toEqual(['recent', 'old']);
		expect(queries[0].table).toBe('events');
		expect(argsOf(queries[0], 'eq')).toEqual(['forum_id', 'f1']);
	});

	it('maps rows to admin events, with an editor-ready description', async () => {
		const rows = [
			row('vaar', '2026-05-01T14:00:00Z', '2026-05-01T16:00:00Z', {
				status: 'published',
				is_historical: true,
				manual_attendee_count: 42,
				published_at: '2026-05-02T10:00:00Z',
				venue_name: 'Campus',
				venue_address: 'Gata 1',
				venue_postal_code: '6509',
				venue_city: 'Kristiansund',
				directions: 'Ta trappa.',
				map_url: 'https://example.org/kart',
				cover_image_path: 'f1/id-vaar/x.webp',
				cover_image_alt: 'Salen'
			})
		];
		const { db } = fakeDb({ query: () => ({ data: rows, error: null }) });
		const { past } = await listAdminEvents(db, 'f1', now);
		expect(past).toEqual([
			{
				id: 'id-vaar',
				slug: 'vaar',
				title: 'Møte vaar',
				startsAt: '2026-05-01T14:00:00Z',
				endsAt: '2026-05-01T16:00:00Z',
				status: 'published',
				isHistorical: true,
				attendeeCount: 42,
				publishedAt: '2026-05-02T10:00:00Z',
				venueName: 'Campus',
				venueAddress: 'Gata 1',
				venuePostalCode: '6509',
				venueCity: 'Kristiansund',
				directions: 'Ta trappa.',
				mapUrl: 'https://example.org/kart',
				description: { type: 'doc', content: [{ type: 'paragraph' }] },
				coverPath: 'f1/id-vaar/x.webp',
				coverAlt: 'Salen',
				countLabel: 'Oppmøte: 42'
			}
		]);
	});

	it('labels counts from RSVPs, with nothing for a past meeting nobody signed up to', async () => {
		const rows = [
			row('uten', '2026-01-01T17:00:00Z', '2026-01-01T19:00:00Z', { status: 'published' }),
			row('med', '2026-02-01T17:00:00Z', '2026-02-01T19:00:00Z', { status: 'published' })
		];
		const { db, rpcs } = fakeDb({
			query: () => ({ data: rows, error: null }),
			rpc: () => ({ data: [{ event_id: 'id-med', going: 1 }], error: null })
		});
		const { past } = await listAdminEvents(db, 'f1', now);
		expect(rpcs).toEqual([
			{ fn: 'event_rsvp_counts', args: { p_event_ids: ['id-uten', 'id-med'] } }
		]);
		expect(past.find((e) => e.slug === 'uten')?.countLabel).toBeNull();
		expect(past.find((e) => e.slug === 'med')?.countLabel).toBe('1 påmeldt');
	});

	it('counts RSVPs for an upcoming published meeting', async () => {
		const rows = [
			row('snart', '2027-02-01T17:00:00Z', '2027-02-01T19:00:00Z', { status: 'published' })
		];
		const { db } = fakeDb({
			query: () => ({ data: rows, error: null }),
			rpc: () => ({ data: [{ event_id: 'id-snart', going: 3 }], error: null })
		});
		const { upcoming } = await listAdminEvents(db, 'f1', now);
		expect(upcoming[0].countLabel).toBe('3 påmeldte');
	});

	it('shows no count for a draft', async () => {
		const rows = [row('utkast', '2027-02-01T17:00:00Z', '2027-02-01T19:00:00Z')];
		const { db } = fakeDb({ query: () => ({ data: rows, error: null }) });
		const { upcoming } = await listAdminEvents(db, 'f1', now);
		expect(upcoming[0].countLabel).toBeNull();
	});

	it('throws when the query fails', async () => {
		const { db } = fakeDb({ query: () => ({ data: null, error: { code: 'X', message: 'down' } }) });
		await expect(listAdminEvents(db, 'f1', now)).rejects.toThrow('Could not load meetings');
	});
});

describe('loadAdminEvent', () => {
	const id = '22222222-2222-4222-8222-222222222222';

	it('loads one meeting of the forum by id', async () => {
		const { db, queries } = fakeDb({
			query: () => ({ data: row('a', '2027-01-01T17:00:00Z', '2027-01-01T19:00:00Z'), error: null })
		});
		const event = await loadAdminEvent(db, 'f1', id);
		expect(event?.slug).toBe('a');
		expect(queries[0].ops).toContainEqual({ name: 'eq', args: ['id', id] });
		expect(queries[0].ops).toContainEqual({ name: 'eq', args: ['forum_id', 'f1'] });
	});

	it('returns null for a missing meeting and, without a query, for a non-uuid id', async () => {
		const missing = fakeDb({ query: () => ({ data: null, error: null }) });
		await expect(loadAdminEvent(missing.db, 'f1', id)).resolves.toBeNull();
		const bad = fakeDb();
		await expect(loadAdminEvent(bad.db, 'f1', 'julemote')).resolves.toBeNull();
		expect(bad.queries).toEqual([]);
	});
});
