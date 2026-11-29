/**
 * iCalendar (RFC 5545) output for meeting downloads and forum calendar feeds.
 * Times in UTC, CRLF line endings, text escaping and 75-octet line folding.
 */

export type IcsEvent = {
	uid: string;
	title: string;
	startsAt: string;
	endsAt: string;
	location: string;
	url: string;
	description: string;
	cancelled: boolean;
};

const MAX_OCTETS = 75;

/** 20260115T170000Z */
function utc(value: string | Date): string {
	return new Date(value)
		.toISOString()
		.replace(/[-:]/g, '')
		.replace(/\.\d{3}/, '');
}

function escapeText(value: string): string {
	return value
		.replace(/\\/g, '\\\\')
		.replace(/;/g, '\\;')
		.replace(/,/g, '\\,')
		.replace(/\r?\n/g, '\\n');
}

function utf8Length(char: string): number {
	const cp = char.codePointAt(0) ?? 0;
	if (cp < 0x80) return 1;
	if (cp < 0x800) return 2;
	if (cp < 0x10000) return 3;
	return 4;
}

/** Split a content line into ≤75-octet lines; continuation lines start with a space. */
function fold(line: string): string[] {
	const out: string[] = [];
	let current = '';
	let octets = 0;
	for (const char of line) {
		const size = utf8Length(char);
		if (octets + size > MAX_OCTETS) {
			out.push(current);
			current = ' ';
			octets = 1;
		}
		current += char;
		octets += size;
	}
	out.push(current);
	return out;
}

function eventLines(event: IcsEvent, stamp: string): string[] {
	return [
		'BEGIN:VEVENT',
		`UID:${event.uid}`,
		`DTSTAMP:${stamp}`,
		`DTSTART:${utc(event.startsAt)}`,
		`DTEND:${utc(event.endsAt)}`,
		`SUMMARY:${escapeText(event.title)}`,
		`LOCATION:${escapeText(event.location)}`,
		`URL:${event.url}`,
		`DESCRIPTION:${escapeText(event.description)}`,
		`STATUS:${event.cancelled ? 'CANCELLED' : 'CONFIRMED'}`,
		'END:VEVENT'
	];
}

export function buildIcs(calendarName: string, events: IcsEvent[], generatedAt: Date): string {
	const stamp = utc(generatedAt);
	const content = [
		'BEGIN:VCALENDAR',
		'VERSION:2.0',
		'PRODID:-//MotOpp//NO',
		'CALSCALE:GREGORIAN',
		'METHOD:PUBLISH',
		`X-WR-CALNAME:${escapeText(calendarName)}`,
		...events.flatMap((event) => eventLines(event, stamp)),
		'END:VCALENDAR'
	];
	return content.flatMap(fold).join('\r\n') + '\r\n';
}
