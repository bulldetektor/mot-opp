/**
 * Date and time display in Norwegian, always in Oslo time. Strings are assembled
 * from formatToParts so ICU differences (Node vs. Workers) cannot change the output.
 */
const TIME_ZONE = 'Europe/Oslo';

const dateParts = new Intl.DateTimeFormat('nb-NO', {
	timeZone: TIME_ZONE,
	weekday: 'long',
	day: 'numeric',
	month: 'long',
	year: 'numeric'
});

const timeParts = new Intl.DateTimeFormat('nb-NO', {
	timeZone: TIME_ZONE,
	hour: '2-digit',
	minute: '2-digit',
	hourCycle: 'h23'
});

function part(parts: Intl.DateTimeFormatPart[], type: Intl.DateTimeFormatPartTypes): string {
	return parts.find((p) => p.type === type)?.value ?? '';
}

/** e.g. "torsdag 15. januar 2026" */
export function formatDate(iso: string): string {
	const parts = dateParts.formatToParts(new Date(iso));
	return `${part(parts, 'weekday')} ${part(parts, 'day')}. ${part(parts, 'month')} ${part(parts, 'year')}`;
}

function formatTime(iso: string): string {
	const parts = timeParts.formatToParts(new Date(iso));
	return `${part(parts, 'hour')}:${part(parts, 'minute')}`;
}

/** e.g. "18:00–20:30" (en dash) */
export function formatTimeRange(startIso: string, endIso: string): string {
	return `${formatTime(startIso)}–${formatTime(endIso)}`;
}
