import { isoToOsloLocal } from '#shared/format/oslo-time.ts';
import type { Attendee } from './types';

const HEADER = ['Navn', 'E-post', 'Firma', 'Anonym', 'Påmeldt'];

/** One CSV field: formula starts are defused with `'`, then quoted when needed. */
function field(value: string | null): string {
	if (!value) return '';
	const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
	return /[;"\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

/** The attendee list as CSV for Excel (BOM, semicolons, CRLF). */
export function attendeesCsv(attendees: Attendee[]): string {
	const rows = attendees.map((a) =>
		[
			a.name,
			a.email,
			a.company,
			a.anonymous ? 'Ja' : 'Nei',
			isoToOsloLocal(a.respondedAt).replace('T', ' ')
		]
			.map(field)
			.join(';')
	);
	return '\uFEFF' + [HEADER.join(';'), ...rows].join('\r\n');
}

export function csvFileName(forumSlug: string, eventSlug: string): string {
	return `${forumSlug}-${eventSlug}-deltakere.csv`;
}
