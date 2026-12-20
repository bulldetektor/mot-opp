import type { AttendeeCount } from './types';

/**
 * The count to show for an event: the admin's manual attendance if set, otherwise the
 * RSVP (going) count. Nothing for a cancelled event, or after the end when nobody signed up.
 */
export function attendeeCount(
	e: { manualCount: number | null; going: number; cancelled: boolean; endsAt: string },
	now: Date
): AttendeeCount {
	if (e.cancelled) return null;
	if (e.manualCount !== null) return { kind: 'attended', count: e.manualCount };
	if (e.going === 0 && new Date(e.endsAt) <= now) return null;
	return { kind: 'signed_up', count: e.going };
}

export function attendeeCountLabel(c: AttendeeCount): string | null {
	if (!c) return null;
	if (c.kind === 'attended') return `Oppmøte: ${c.count}`;
	if (c.count === 0) return 'Ingen påmeldte ennå';
	return c.count === 1 ? '1 påmeldt' : `${c.count} påmeldte`;
}

/** «og 3 anonyme» after a list of names, «3 anonyme» on its own. Null when there are none. */
export function anonymousLabel(count: number, withNames: boolean): string | null {
	if (count <= 0) return null;
	const text = count === 1 ? '1 anonym' : `${count} anonyme`;
	return withNames ? `og ${text}` : text;
}
