import { describe, expect, it } from 'vitest';
import { formatDate, formatTimeRange } from './oslo-time';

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
