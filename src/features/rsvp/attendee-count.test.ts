import { describe, expect, it } from 'vitest';
import { anonymousLabel, attendeeCount, attendeeCountLabel } from './attendee-count';

const now = new Date('2026-06-01T12:00:00Z');
const upcoming = '2026-06-02T12:00:00Z';
const ended = '2026-05-31T12:00:00Z';

const base = { manualCount: null, going: 0, cancelled: false, endsAt: upcoming };

describe('attendeeCount', () => {
	it('prefers the manual count, before and after the end', () => {
		for (const endsAt of [upcoming, ended]) {
			const c = attendeeCount({ ...base, manualCount: 35, going: 38, endsAt }, now);
			expect(c).toEqual({ kind: 'attended', count: 35 });
			expect(attendeeCountLabel(c)).toBe('Oppmøte: 35');
		}
	});

	it('uses the going count before the end', () => {
		const c = attendeeCount({ ...base, going: 38 }, now);
		expect(c).toEqual({ kind: 'signed_up', count: 38 });
		expect(attendeeCountLabel(c)).toBe('38 påmeldte');
		expect(attendeeCountLabel(attendeeCount({ ...base, going: 1 }, now))).toBe('1 påmeldt');
		expect(attendeeCountLabel(attendeeCount({ ...base, going: 0 }, now))).toBe(
			'Ingen påmeldte ennå'
		);
	});

	it('is null after the end with no manual count and nobody going', () => {
		expect(attendeeCount({ ...base, endsAt: ended }, now)).toBeNull();
		expect(attendeeCountLabel(null)).toBeNull();
	});

	it('still shows the going count after the end when above zero', () => {
		const c = attendeeCount({ ...base, going: 3, endsAt: ended }, now);
		expect(attendeeCountLabel(c)).toBe('3 påmeldte');
	});

	it('is null for a cancelled event', () => {
		expect(attendeeCount({ ...base, cancelled: true, manualCount: 5, going: 4 }, now)).toBeNull();
		expect(attendeeCount({ ...base, cancelled: true, going: 4 }, now)).toBeNull();
	});
});

describe('anonymousLabel', () => {
	it('words the anonymous count with or without names', () => {
		expect(anonymousLabel(1, true)).toBe('og 1 anonym');
		expect(anonymousLabel(3, true)).toBe('og 3 anonyme');
		expect(anonymousLabel(2, false)).toBe('2 anonyme');
		expect(anonymousLabel(1, false)).toBe('1 anonym');
		expect(anonymousLabel(0, true)).toBeNull();
	});
});
