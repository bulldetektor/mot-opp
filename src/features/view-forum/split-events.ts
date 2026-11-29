import type { EventSummary } from './types';

/** The columns this slice reads from public.events. */
export type EventRow = {
	slug: string;
	title: string;
	starts_at: string;
	ends_at: string;
	venue_name: string;
	status: string;
	is_historical: boolean;
	manual_attendee_count: number | null;
};

function toSummary(row: EventRow): EventSummary {
	return {
		slug: row.slug,
		title: row.title,
		startsAt: row.starts_at,
		endsAt: row.ends_at,
		venueName: row.venue_name,
		cancelled: row.status === 'cancelled',
		// RSVP counts arrive in step 6; until then only historical meetings have a count.
		attendeeCount: row.is_historical ? row.manual_attendee_count : null
	};
}

/**
 * Upcoming = not yet ended (soonest first); past = ended (newest first).
 */
export function splitEvents(
	rows: EventRow[],
	now: Date
): { upcoming: EventSummary[]; past: EventSummary[] } {
	const byStart = (a: EventRow, b: EventRow) => a.starts_at.localeCompare(b.starts_at);
	const upcoming = rows.filter((r) => new Date(r.ends_at) >= now).sort(byStart);
	const past = rows
		.filter((r) => new Date(r.ends_at) < now)
		.sort(byStart)
		.reverse();
	return { upcoming: upcoming.map(toSummary), past: past.map(toSummary) };
}
