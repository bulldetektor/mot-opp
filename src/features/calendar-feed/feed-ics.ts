import { buildIcs } from '#shared/ics/build-ics.ts';
import { toPlainText } from '#shared/rich-text/render.ts';

/** The columns this slice reads from public.events. */
export type FeedRow = {
	id: string;
	slug: string;
	title: string;
	starts_at: string;
	ends_at: string;
	venue_name: string;
	venue_address: string;
	description_json: unknown;
	status: string;
	sequence: number;
	updated_at: string;
};

/**
 * The forum's subscribable calendar. UID (`<id>@motopp`) and URL scheme must match
 * the single-meeting download in view-event, so calendar apps treat them as one event.
 */
export function feedIcs(
	forumName: string,
	forumSlug: string,
	rows: FeedRow[],
	siteUrl: string,
	generatedAt: Date
): string {
	return buildIcs(
		`${forumName} (MøtOpp)`,
		rows.map((row) => {
			const url = `${siteUrl}/${forumSlug}/${row.slug}`;
			return {
				uid: `${row.id}@motopp`,
				title: row.title,
				startsAt: row.starts_at,
				endsAt: row.ends_at,
				location: [row.venue_name, row.venue_address].filter(Boolean).join(', '),
				url,
				description: [toPlainText(row.description_json), url].filter(Boolean).join('\n\n'),
				cancelled: row.status === 'cancelled',
				sequence: row.sequence,
				lastModified: row.updated_at
			};
		}),
		generatedAt
	);
}
