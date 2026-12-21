import { attendeeCount, attendeeCountLabel } from '#features/rsvp';
import type { EventSummary } from './types';

/** The columns this slice reads from public.events. */
export type EventRow = {
	id: string;
	slug: string;
	title: string;
	starts_at: string;
	ends_at: string;
	venue_name: string;
	status: string;
	is_historical: boolean;
	manual_attendee_count: number | null;
};

function toSummary(row: EventRow, going: Map<string, number>, now: Date): EventSummary {
	return {
		slug: row.slug,
		title: row.title,
		startsAt: row.starts_at,
		endsAt: row.ends_at,
		venueName: row.venue_name,
		cancelled: row.status === 'cancelled',
		countLabel: attendeeCountLabel(
			attendeeCount(
				{
					manualCount: row.manual_attendee_count,
					going: going.get(row.id) ?? 0,
					cancelled: row.status === 'cancelled',
					endsAt: row.ends_at
				},
				now
			)
		)
	};
}

/**
 * Upcoming = not yet ended (soonest first); past = ended (newest first).
 */
export function splitEvents(
	rows: EventRow[],
	going: Map<string, number>,
	now: Date
): { upcoming: EventSummary[]; past: EventSummary[] } {
	const byStart = (a: EventRow, b: EventRow) => a.starts_at.localeCompare(b.starts_at);
	const upcoming = rows.filter((r) => new Date(r.ends_at) >= now).sort(byStart);
	const past = rows
		.filter((r) => new Date(r.ends_at) < now)
		.sort(byStart)
		.reverse();
	const summarize = (r: EventRow) => toSummary(r, going, now);
	return { upcoming: upcoming.map(summarize), past: past.map(summarize) };
}
