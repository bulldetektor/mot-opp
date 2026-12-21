import { describe, expect, it } from 'vitest';
import { splitEvents, type EventRow } from './split-events';

const row = (
	slug: string,
	startsAt: string,
	endsAt: string,
	extra: Partial<EventRow> = {}
): EventRow => ({
	id: `id-${slug}`,
	slug,
	title: slug,
	starts_at: startsAt,
	ends_at: endsAt,
	venue_name: 'Biblioteket',
	status: 'published',
	is_historical: false,
	manual_attendee_count: null,
	...extra
});

const now = new Date('2026-06-01T12:00:00Z');

describe('splitEvents', () => {
	it('puts meetings that have not ended in upcoming (soonest first) and the rest in past (newest first)', () => {
		const rows = [
			row('gammel', '2026-01-10T17:00:00Z', '2026-01-10T19:00:00Z'),
			row('nyere', '2026-05-10T17:00:00Z', '2026-05-10T19:00:00Z'),
			row('pagar', '2026-06-01T11:00:00Z', '2026-06-01T13:00:00Z'),
			row('senere', '2026-09-10T17:00:00Z', '2026-09-10T19:00:00Z')
		];
		const { upcoming, past } = splitEvents(rows, new Map(), now);
		expect(upcoming.map((e) => e.slug)).toEqual(['pagar', 'senere']);
		expect(past.map((e) => e.slug)).toEqual(['nyere', 'gammel']);
	});

	it('shows the manual attendance for any meeting that has one', () => {
		const rows = [
			row('manuell', '2026-01-10T17:00:00Z', '2026-01-10T19:00:00Z', {
				manual_attendee_count: 37
			})
		];
		const { past } = splitEvents(rows, new Map([['id-manuell', 5]]), now);
		expect(past[0].countLabel).toBe('Oppmøte: 37');
	});

	it('falls back to the RSVP count, and shows nothing for a past meeting nobody signed up to', () => {
		const rows = [
			row('pamelding', '2026-01-10T17:00:00Z', '2026-01-10T19:00:00Z'),
			row('tomt', '2026-02-10T17:00:00Z', '2026-02-10T19:00:00Z')
		];
		const { past } = splitEvents(rows, new Map([['id-pamelding', 5]]), now);
		expect(past.find((e) => e.slug === 'pamelding')?.countLabel).toBe('5 påmeldte');
		expect(past.find((e) => e.slug === 'tomt')?.countLabel).toBeNull();
	});

	it('says nobody has signed up yet for an upcoming meeting without RSVPs', () => {
		const rows = [row('snart', '2026-07-10T17:00:00Z', '2026-07-10T19:00:00Z')];
		expect(splitEvents(rows, new Map(), now).upcoming[0].countLabel).toBe('Ingen påmeldte ennå');
	});

	it('shows no count for a cancelled meeting', () => {
		const rows = [
			row('avlyst', '2026-07-10T17:00:00Z', '2026-07-10T19:00:00Z', {
				status: 'cancelled',
				manual_attendee_count: 9
			})
		];
		expect(splitEvents(rows, new Map([['id-avlyst', 4]]), now).upcoming[0].countLabel).toBeNull();
	});

	it('maps database rows to the page shape', () => {
		const rows = [
			row('avlyst', '2026-07-01T17:00:00Z', '2026-07-01T19:00:00Z', { status: 'cancelled' })
		];
		expect(splitEvents(rows, new Map(), now).upcoming).toEqual([
			{
				slug: 'avlyst',
				title: 'avlyst',
				startsAt: '2026-07-01T17:00:00Z',
				endsAt: '2026-07-01T19:00:00Z',
				venueName: 'Biblioteket',
				cancelled: true,
				countLabel: null
			}
		]);
	});
});
