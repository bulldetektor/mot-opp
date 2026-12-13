import { buildIcs } from '#shared/ics/build-ics.ts';
import { icsLocation } from '#shared/ics/location.ts';
import type { EventDetails } from './types';

/** Calendar file for one meeting. UID and URL scheme are shared with the forum feed. */
export function eventIcs(event: EventDetails, siteUrl: string, generatedAt: Date): string {
	const url = `${siteUrl}/${event.forumSlug}/${event.slug}`;
	return buildIcs(
		event.forumName,
		[
			{
				uid: `${event.id}@motopp`,
				title: event.title,
				startsAt: event.startsAt,
				endsAt: event.endsAt,
				location: icsLocation(event),
				url,
				description: [
					event.descriptionText,
					event.directions && `Slik finner du fram: ${event.directions}`,
					url
				]
					.filter(Boolean)
					.join('\n\n'),
				cancelled: event.cancelled,
				sequence: event.sequence,
				lastModified: event.updatedAt
			}
		],
		generatedAt
	);
}
