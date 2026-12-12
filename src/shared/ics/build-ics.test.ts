import { describe, expect, it } from 'vitest';
import { buildIcs, type IcsEvent } from './build-ics';

const generatedAt = new Date('2026-11-29T12:00:00Z');

const winter: IcsEvent = {
	uid: 'abc@motopp',
	title: 'Julemøte, mat og prat; velkommen',
	startsAt: '2026-01-15T17:00:00Z',
	endsAt: '2026-01-15T19:30:00Z',
	location: 'Kristiansund bibliotek, Kaibakken 1',
	url: 'https://motopp.no/ksuitf/julemote',
	description: 'Program:\nLynforedrag',
	cancelled: false,
	sequence: 3,
	lastModified: '2026-12-12T10:15:00Z'
};

const unfold = (ics: string) => ics.replace(/\r\n /g, '');
const lines = (ics: string) => ics.split('\r\n').slice(0, -1);

describe('buildIcs', () => {
	it('writes SEQUENCE and LAST-MODIFIED for calendar revisions', () => {
		const ics = buildIcs('KSU IT-Forum', [winter], generatedAt);
		expect(ics).toContain('\r\nSEQUENCE:3\r\n');
		expect(ics).toContain('\r\nLAST-MODIFIED:20261212T101500Z\r\n');
	});

	it('writes times in UTC, winter and summer', () => {
		const summer = {
			...winter,
			uid: 'def@motopp',
			startsAt: '2026-07-16T16:00:00Z',
			endsAt: '2026-07-16T18:00:00Z'
		};
		const ics = buildIcs('KSU IT-Forum', [winter, summer], generatedAt);
		expect(ics).toContain('\r\nDTSTART:20260115T170000Z\r\n');
		expect(ics).toContain('\r\nDTEND:20260115T193000Z\r\n');
		expect(ics).toContain('\r\nDTSTART:20260716T160000Z\r\n');
		expect(ics).toContain('\r\nDTSTAMP:20261129T120000Z\r\n');
	});

	it('escapes commas, semicolons, backslashes and newlines in text', () => {
		const ics = unfold(
			buildIcs('KSU IT-Forum', [{ ...winter, location: 'C:\\Rom 1' }], generatedAt)
		);
		expect(ics).toContain('\r\nSUMMARY:Julemøte\\, mat og prat\\; velkommen\r\n');
		expect(ics).toContain('\r\nDESCRIPTION:Program:\\nLynforedrag\r\n');
		expect(ics).toContain('\r\nLOCATION:C:\\\\Rom 1\r\n');
	});

	it('has the calendar wrapper, one event block and CRLF line endings', () => {
		const ics = buildIcs('KSU IT-Forum', [winter], generatedAt);
		expect(ics.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//MotOpp//NO\r\n')).toBe(true);
		expect(ics).toContain('\r\nMETHOD:PUBLISH\r\n');
		expect(ics).toContain('\r\nX-WR-CALNAME:KSU IT-Forum\r\n');
		expect(ics).toContain('\r\nUID:abc@motopp\r\n');
		expect(ics).toContain('\r\nURL:https://motopp.no/ksuitf/julemote\r\n');
		expect(ics).toContain('\r\nSTATUS:CONFIRMED\r\n');
		expect(ics.endsWith('END:VEVENT\r\nEND:VCALENDAR\r\n')).toBe(true);
		expect(ics.replace(/\r\n/g, '')).not.toContain('\n');
	});

	it('folds long lines at 75 octets without splitting UTF-8 characters', () => {
		const title = 'Møte om ærlige, ødeløse åpne data '.repeat(6);
		const ics = buildIcs('KSU IT-Forum', [{ ...winter, title }], generatedAt);
		for (const line of lines(ics)) {
			expect(Buffer.byteLength(line, 'utf8')).toBeLessThanOrEqual(75);
			expect(line).not.toContain('\uFFFD');
		}
		const escaped = title.replace(/,/g, '\\,');
		expect(unfold(ics)).toContain(`\r\nSUMMARY:${escaped}\r\n`);
	});

	it('never lets control characters start a new calendar property', () => {
		const hostile = {
			...winter,
			title: 'Møte\rATTENDEE:mailto:x@evil.example',
			description: 'a\r\nb\u0000c\u001bd',
			url: 'https://motopp.no/x\r\nX-EVIL:1',
			uid: 'abc\n@motopp'
		};
		const ics = buildIcs('KSU IT-Forum', [hostile], generatedAt);
		// Only CRLF line breaks, and no line that starts a property other than the expected ones.
		// eslint-disable-next-line no-control-regex
		expect(ics.replace(/\r\n/g, '')).not.toMatch(/[\r\n\u0000-\u0008\u000b-\u001f\u007f]/);
		const properties = unfold(ics)
			.split('\r\n')
			.map((l) => l.split(/[:;]/)[0]);
		expect(properties).not.toContain('ATTENDEE');
		expect(properties).not.toContain('X-EVIL');
		expect(unfold(ics)).toContain('\r\nDESCRIPTION:a\\nbcd\r\n');
	});

	it('marks cancelled meetings', () => {
		const ics = buildIcs('KSU IT-Forum', [{ ...winter, cancelled: true }], generatedAt);
		expect(ics).toContain('\r\nSTATUS:CANCELLED\r\n');
	});

	it('produces a valid empty calendar', () => {
		const ics = buildIcs('KSU IT-Forum', [], generatedAt);
		expect(ics).not.toContain('BEGIN:VEVENT');
		expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
	});
});
