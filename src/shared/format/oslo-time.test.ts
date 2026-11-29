import { describe, expect, it } from 'vitest';
import { formatDate, formatTimeRange, formatWhen } from './oslo-time';

describe('formatWhen', () => {
	it('shows one date and a time range for a normal meeting', () => {
		expect(formatWhen('2026-01-15T17:00:00Z', '2026-01-15T19:30:00Z')).toBe(
			'torsdag 15. januar 2026 kl. 18:00–20:30'
		);
	});

	it('keeps one date for a meeting that runs past midnight', () => {
		expect(formatWhen('2026-01-15T22:00:00Z', '2026-01-16T00:30:00Z')).toBe(
			'torsdag 15. januar 2026 kl. 23:00–01:30'
		);
	});

	it('shows both dates for a meeting of 24 hours or more', () => {
		expect(formatWhen('2026-06-05T07:00:00Z', '2026-06-07T14:00:00Z')).toBe(
			'fredag 5. juni 2026 kl. 09:00 – søndag 7. juni 2026 kl. 16:00'
		);
	});
});

describe('formatDate', () => {
	it('formats the date in Norwegian, Oslo time', () => {
		expect(formatDate('2026-01-15T17:00:00Z')).toBe('torsdag 15. januar 2026');
	});

	it('uses the Oslo date when UTC is still the previous day', () => {
		expect(formatDate('2026-07-15T22:30:00Z')).toBe('torsdag 16. juli 2026');
	});
});

describe('formatTimeRange', () => {
	it('shows Oslo time in winter (UTC+1)', () => {
		expect(formatTimeRange('2026-01-15T17:00:00Z', '2026-01-15T19:30:00Z')).toBe('18:00–20:30');
	});

	it('shows Oslo time in summer (UTC+2)', () => {
		expect(formatTimeRange('2026-07-16T16:00:00Z', '2026-07-16T18:00:00Z')).toBe('18:00–20:00');
	});

	it('shows times only when the meeting crosses midnight', () => {
		expect(formatTimeRange('2026-01-15T22:00:00Z', '2026-01-16T00:30:00Z')).toBe('23:00–01:30');
	});
});
