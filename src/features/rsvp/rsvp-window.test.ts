import { describe, expect, it } from 'vitest';
import { ownRsvpLabel, rsvpWindow } from './rsvp-window';

const now = new Date('2026-06-01T12:00:00Z');
const event = {
	cancelled: false,
	historical: false,
	startsAt: '2026-06-02T12:00:00Z',
	endsAt: '2026-06-02T14:00:00Z'
};

describe('rsvpWindow', () => {
	it('is open with names visible before the start', () => {
		expect(rsvpWindow(event, now)).toEqual({ open: true, namesVisible: true });
	});

	it('is closed with names visible between start and end', () => {
		const during = new Date('2026-06-02T13:00:00Z');
		expect(rsvpWindow(event, during)).toEqual({ open: false, namesVisible: true });
	});

	it('is closed with names hidden after the end', () => {
		const after = new Date('2026-06-02T15:00:00Z');
		expect(rsvpWindow(event, after)).toEqual({ open: false, namesVisible: false });
	});

	it('is closed and hidden when cancelled or historical', () => {
		const closed = { open: false, namesVisible: false };
		expect(rsvpWindow({ ...event, cancelled: true }, now)).toEqual(closed);
		expect(rsvpWindow({ ...event, historical: true }, now)).toEqual(closed);
	});
});

describe('ownRsvpLabel', () => {
	it('is present tense until the meeting is over', () => {
		expect(ownRsvpLabel({ open: true, namesVisible: true })).toBe('Du er påmeldt');
		expect(ownRsvpLabel({ open: false, namesVisible: true })).toBe('Du er påmeldt');
	});

	it('is past tense once the meeting has ended or is cancelled', () => {
		expect(ownRsvpLabel({ open: false, namesVisible: false })).toBe('Du var påmeldt');
	});
});
