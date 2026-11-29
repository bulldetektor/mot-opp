import { describe, expect, it } from 'vitest';
import { splitEvents, type EventRow } from './split-events';

const row = (
	slug: string,
	startsAt: string,
	endsAt: string,
	extra: Partial<EventRow> = {}
): EventRow => ({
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
		const { upcoming, past } = splitEvents(rows, now);
		expect(upcoming.map((e) => e.slug)).toEqual(['pagar', 'senere']);
		expect(past.map((e) => e.slug)).toEqual(['nyere', 'gammel']);
	});

	it('shows the manual attendee count only for historical meetings', () => {
		const rows = [
			row('historisk', '2026-01-10T17:00:00Z', '2026-01-10T19:00:00Z', {
				is_historical: true,
				manual_attendee_count: 42
			}),
			row('vanlig', '2026-02-10T17:00:00Z', '2026-02-10T19:00:00Z', { manual_attendee_count: 7 })
		];
		const { past } = splitEvents(rows, now);
		expect(past.find((e) => e.slug === 'historisk')?.attendeeCount).toBe(42);
		expect(past.find((e) => e.slug === 'vanlig')?.attendeeCount).toBeNull();
	});

	it('maps database rows to the page shape', () => {
		const rows = [
			row('avlyst', '2026-07-01T17:00:00Z', '2026-07-01T19:00:00Z', { status: 'cancelled' })
		];
		expect(splitEvents(rows, now).upcoming).toEqual([
			{
				slug: 'avlyst',
				title: 'avlyst',
				startsAt: '2026-07-01T17:00:00Z',
				endsAt: '2026-07-01T19:00:00Z',
				venueName: 'Biblioteket',
				cancelled: true,
				attendeeCount: null
			}
		]);
	});
});
