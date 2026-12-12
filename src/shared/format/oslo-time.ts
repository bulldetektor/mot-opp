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

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * When a meeting takes place, e.g. "torsdag 15. januar 2026 kl. 18:00–20:30".
 * Meetings of 24 hours or more show both dates, so they never look like one evening.
 */
export function formatWhen(startIso: string, endIso: string): string {
	if (new Date(endIso).getTime() - new Date(startIso).getTime() >= DAY_MS) {
		return `${formatDate(startIso)} kl. ${formatTime(startIso)} – ${formatDate(endIso)} kl. ${formatTime(endIso)}`;
	}
	return `${formatDate(startIso)} kl. ${formatTimeRange(startIso, endIso)}`;
}

const localParts = new Intl.DateTimeFormat('en-CA', {
	timeZone: TIME_ZONE,
	year: 'numeric',
	month: '2-digit',
	day: '2-digit',
	hour: '2-digit',
	minute: '2-digit',
	hourCycle: 'h23'
});

/** An instant as a datetime-local value in Oslo time, e.g. "2026-01-15T18:00". */
export function isoToOsloLocal(iso: string): string {
	const parts = localParts.formatToParts(new Date(iso));
	const hour = part(parts, 'hour') === '24' ? '00' : part(parts, 'hour');
	return `${part(parts, 'year')}-${part(parts, 'month')}-${part(parts, 'day')}T${hour}:${part(parts, 'minute')}`;
}

const LOCAL_FORMAT = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;
const HOUR_MS = 60 * 60 * 1000;

/**
 * A datetime-local value read as Oslo time, as a UTC ISO string. Returns null for a bad
 * format or a time that does not exist (spring DST gap). The repeated autumn hour
 * resolves to its first occurrence.
 */
export function osloLocalToIso(value: string): string | null {
	const match = LOCAL_FORMAT.exec(value);
	if (!match) return null;
	const [year, month, day, hour, minute] = match.slice(1).map(Number);
	const wallAsUtc = Date.UTC(year, month - 1, day, hour, minute);
	// Oslo is UTC+1 or UTC+2; accept an offset only if it formats back to the input.
	for (const offsetHours of [2, 1]) {
		const candidate = new Date(wallAsUtc - offsetHours * HOUR_MS);
		if (isoToOsloLocal(candidate.toISOString()) === value) return candidate.toISOString();
	}
	return null;
}
