import { describe, expect, it } from 'vitest';
import { attendeesCsv, csvFileName } from './attendees-csv';
import type { Attendee } from './types';

const attendee = (over: Partial<Attendee> = {}): Attendee => ({
	name: 'Kari Nordmann',
	email: 'kari@example.test',
	company: 'Firma AS',
	anonymous: false,
	respondedAt: '2026-06-01T15:30:00Z',
	...over
});

const lines = (csv: string) => csv.slice(1).split('\r\n');

describe('attendeesCsv', () => {
	it('starts with a BOM and the header', () => {
		const csv = attendeesCsv([]);
		expect(csv.startsWith('\uFEFF')).toBe(true);
		expect(lines(csv)[0]).toBe('Navn;E-post;Firma;Anonym;Påmeldt');
	});

	it('writes one row per attendee with Oslo time and Ja/Nei', () => {
		const csv = attendeesCsv([attendee(), attendee({ name: 'Anon', anonymous: true })]);
		expect(lines(csv)).toEqual([
			'Navn;E-post;Firma;Anonym;Påmeldt',
			'Kari Nordmann;kari@example.test;Firma AS;Nei;2026-06-01 17:30',
			'Anon;kari@example.test;Firma AS;Ja;2026-06-01 17:30'
		]);
	});

	it('quotes fields with quotes and semicolons, doubling quotes', () => {
		const row = lines(attendeesCsv([attendee({ name: 'Ola "Ola" Nordmann', company: 'A;B' })]))[1];
		expect(row.startsWith('"Ola ""Ola"" Nordmann";')).toBe(true);
		expect(row).toContain(';"A;B";');
	});

	it('quotes fields with line breaks', () => {
		const csv = attendeesCsv([attendee({ company: 'A\nB' })]);
		expect(csv).toContain('"A\nB"');
	});

	it('neutralizes spreadsheet formulas', () => {
		const names = ['=SUM(A1)', '+1', '-1', '@x'];
		const rows = lines(attendeesCsv(names.map((name) => attendee({ name })))).slice(1);
		expect(rows.map((r) => r.split(';')[0])).toEqual(["'=SUM(A1)", "'+1", "'-1", "'@x"]);
	});

	it('neutralizes a leading tab or carriage return', () => {
		const csv = attendeesCsv([attendee({ name: '\t=1+1' }), attendee({ name: '\r=1' })]);
		expect(csv).toContain("\n'\t=1+1;");
		expect(csv).toContain('\n"\'\r=1";');
	});

	it('leaves Norwegian letters alone and empties null fields', () => {
		const rows = lines(
			attendeesCsv([attendee({ name: 'Ærlig Øystein Ås', email: null, company: null })])
		);
		expect(rows[1]).toBe('Ærlig Øystein Ås;;;Nei;2026-06-01 17:30');
	});
});

describe('csvFileName', () => {
	it('joins forum and meeting slugs', () => {
		expect(csvFileName('e2e-admin', 'rsvp-mote')).toBe('e2e-admin-rsvp-mote-deltakere.csv');
	});
});
