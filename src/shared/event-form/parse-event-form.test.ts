import { describe, expect, it } from 'vitest';
import { parseEventForm } from './parse-event-form';

const NOW = new Date('2026-03-01T12:00:00Z');

function form(fields: Record<string, string | File> = {}): FormData {
	const base: Record<string, string | File> = {
		title: 'Sikkerhet i skyen',
		date: '2026-04-15',
		start_time: '18:00',
		duration: '120',
		venue_name: 'Rådhuset',
		venue_address: 'Rådhusgata 1',
		venue_postal_code: '',
		venue_city: '',
		directions: '',
		map_url: '',
		description: '',
		cover_alt: '',
		attendee_count: ''
	};
	const data = new FormData();
	for (const [key, value] of Object.entries({ ...base, ...fields })) data.set(key, value);
	return data;
}

function errorsOf(
	fields: Record<string, string | File>,
	mode: 'event' | 'past' = 'event',
	hasCover = false
) {
	const result = parseEventForm(form(fields), { mode, now: NOW, hasCover });
	if (result.ok) throw new Error('expected failure');
	return result.errors;
}

const image = () => new File([new Uint8Array([1, 2, 3])], 'cover.png', { type: 'image/png' });

describe('parseEventForm (event)', () => {
	it('returns trimmed, normalised input for a valid form', () => {
		const result = parseEventForm(
			form({
				title: '  Sikkerhet i skyen ',
				venue_name: ' Rådhuset ',
				map_url: ' https://maps.example/x '
			}),
			{ mode: 'event', now: NOW, hasCover: false }
		);
		expect(result).toMatchObject({
			ok: true,
			cover: null,
			input: {
				title: 'Sikkerhet i skyen',
				startsAt: '2026-04-15T16:00:00.000Z',
				endsAt: '2026-04-15T18:00:00.000Z',
				venueName: 'Rådhuset',
				venueAddress: 'Rådhusgata 1',
				venuePostalCode: '',
				venueCity: '',
				directions: '',
				mapUrl: 'https://maps.example/x',
				coverAlt: '',
				removeCover: false,
				attendeeCount: null
			}
		});
	});

	it('rejects an unreadable description', () => {
		const result = parseEventForm(form({ description: '{not json' }), {
			mode: 'event',
			now: NOW,
			hasCover: false
		});
		expect(result.ok).toBe(false);
		if (!result.ok) expect(result.errors.description).toBeTruthy();
	});

	it('sanitises a valid description', () => {
		const raw = JSON.stringify({
			type: 'doc',
			content: [
				{
					type: 'paragraph',
					content: [{ type: 'text', text: 'Hei', marks: [{ type: 'underline' }] }]
				},
				{ type: 'script', content: [{ type: 'text', text: 'evil' }] }
			]
		});
		const result = parseEventForm(form({ description: raw }), {
			mode: 'event',
			now: NOW,
			hasCover: false
		});
		expect(result.ok).toBe(true);
		if (result.ok) {
			expect(JSON.stringify(result.input.description)).not.toMatch(/underline|script/);
			expect(JSON.stringify(result.input.description)).toContain('Hei');
		}
	});

	it('requires a title', () => {
		expect(errorsOf({ title: ' ' }).title).toBe('Skriv en tittel.');
	});

	it('has no slug in the input', () => {
		const result = parseEventForm(form(), { mode: 'event', now: NOW, hasCover: false });
		expect(result.ok && 'slug' in result.input).toBe(false);
	});

	it('turns date, start and duration into Oslo-time instants', () => {
		const result = parseEventForm(
			form({ date: '2026-01-15', start_time: '18:00', duration: '150' }),
			{ mode: 'event', now: NOW, hasCover: false }
		);
		expect(result).toMatchObject({
			ok: true,
			input: { startsAt: '2026-01-15T17:00:00.000Z', endsAt: '2026-01-15T19:30:00.000Z' }
		});
	});

	it('requires date, start and duration', () => {
		expect(errorsOf({ date: '' }).date).toBe('Velg dato.');
		expect(errorsOf({ start_time: '' }).startTime).toBe('Velg starttidspunkt.');
		expect(errorsOf({ duration: '' }).duration).toBe('Velg varighet.');
	});

	it('rejects a duration that is not a positive whole number of minutes', () => {
		for (const bad of ['0', '-30', 'abc', '1.5']) {
			expect(errorsOf({ duration: bad }).duration).toBe('Velg varighet.');
		}
	});

	it('limits the duration to 366 days without throwing', () => {
		for (const big of ['527041', '99999999999999999999']) {
			expect(errorsOf({ duration: big }).duration).toBe('Velg varighet.');
		}
		const max = parseEventForm(form({ duration: '527040' }), {
			mode: 'event',
			now: NOW,
			hasCover: false
		});
		expect(max.ok).toBe(true);
	});

	it('accepts an odd duration so stored meetings round-trip', () => {
		const result = parseEventForm(form({ start_time: '18:10', duration: '200' }), {
			mode: 'event',
			now: NOW,
			hasCover: false
		});
		expect(result).toMatchObject({
			ok: true,
			input: { startsAt: '2026-04-15T16:10:00.000Z', endsAt: '2026-04-15T19:30:00.000Z' }
		});
	});

	it('flags a start time that does not exist (spring DST gap)', () => {
		expect(errorsOf({ date: '2027-03-28', start_time: '02:30' }).startTime).toBe(
			'Tidspunktet finnes ikke (sommertid).'
		);
	});

	it('accepts an empty or four-digit postal code only', () => {
		for (const bad of ['651', '65170', 'abcd']) {
			expect(errorsOf({ venue_postal_code: bad }).venuePostalCode).toBe(
				'Postnummeret må ha fire siffer.'
			);
		}
		const result = parseEventForm(
			form({ venue_postal_code: ' 6509 ', venue_city: ' Kristiansund ' }),
			{
				mode: 'event',
				now: NOW,
				hasCover: false
			}
		);
		expect(result).toMatchObject({
			ok: true,
			input: { venuePostalCode: '6509', venueCity: 'Kristiansund' }
		});
	});

	it('limits the directions to 1000 characters', () => {
		expect(errorsOf({ directions: 'a'.repeat(1001) }).directions).toBe(
			'Teksten kan ha høyst 1000 tegn.'
		);
		const ok = parseEventForm(form({ directions: ' ' + 'a'.repeat(1000) + ' ' }), {
			mode: 'event',
			now: NOW,
			hasCover: false
		});
		expect(ok.ok && ok.input.directions).toBe('a'.repeat(1000));
	});

	it('normalizes CRLF line breaks in the directions before counting and storing', () => {
		const opts = { mode: 'event', now: NOW, hasCover: false } as const;
		const stored = parseEventForm(form({ directions: 'a\r\nb' }), opts);
		expect(stored.ok && stored.input.directions).toBe('a\nb');
		// 999 characters once normalized, 1048 if every break counted two.
		const long = Array.from({ length: 50 }, () => 'a'.repeat(19)).join('\r\n');
		const ok = parseEventForm(form({ directions: long }), opts);
		expect(ok.ok && ok.input.directions.length).toBe(999);
	});

	it('only accepts http(s) map links', () => {
		expect(errorsOf({ map_url: 'ftp://x' }).mapUrl).toBe(
			'Kartlenken må starte med http:// eller https://.'
		);
	});

	it('lowercases the map link scheme (phones capitalise it)', () => {
		for (const [raw, stored] of [
			['HTTPS://x.no/a', 'https://x.no/a'],
			['Http://x.no/B', 'http://x.no/B']
		]) {
			const result = parseEventForm(form({ map_url: raw }), {
				mode: 'event',
				now: NOW,
				hasCover: false
			});
			expect(result.ok && result.input.mapUrl).toBe(stored);
		}
	});

	it('requires alt text for a new cover', () => {
		expect(errorsOf({ cover: image() }).coverAlt).toBe('Beskriv bildet kort.');
	});

	it('requires alt text when keeping an existing cover', () => {
		expect(errorsOf({}, 'event', true).coverAlt).toBe('Beskriv bildet kort.');
		const removing = parseEventForm(form({ remove_cover: 'yes' }), {
			mode: 'event',
			now: NOW,
			hasCover: true
		});
		expect(removing.ok).toBe(true);
	});

	it('treats an empty file input as no cover', () => {
		const result = parseEventForm(form({ cover: new File([], '') }), {
			mode: 'event',
			now: NOW,
			hasCover: false
		});
		expect(result).toMatchObject({ ok: true, cover: null });
	});

	it('returns the chosen cover file', () => {
		const result = parseEventForm(form({ cover: image(), cover_alt: 'Scene' }), {
			mode: 'event',
			now: NOW,
			hasCover: false
		});
		expect(result.ok && result.cover?.name).toBe('cover.png');
	});

	it('validates attendee count', () => {
		const past = { date: '2026-02-01', start_time: '18:00', duration: '120' };
		for (const bad of ['-1', '2.5', 'x']) {
			expect(errorsOf({ ...past, attendee_count: bad }).attendeeCount).toBe(
				'Skriv et helt tall (0 eller mer).'
			);
		}
		const ok = parseEventForm(form({ ...past, attendee_count: '42' }), {
			mode: 'event',
			now: NOW,
			hasCover: false
		});
		expect(ok.ok && ok.input.attendeeCount).toBe(42);
	});

	it('caps attendee count at 100000', () => {
		const past = { date: '2026-02-01', start_time: '18:00', duration: '120' };
		for (const big of ['100001', '2147483648', '99999999999999999999']) {
			expect(errorsOf({ ...past, attendee_count: big }).attendeeCount).toBe('Tallet er for stort.');
		}
		const max = parseEventForm(form({ ...past, attendee_count: '100000' }), {
			mode: 'event',
			now: NOW,
			hasCover: false
		});
		expect(max.ok && max.input.attendeeCount).toBe(100000);
	});

	it('rejects attendee count before the meeting has started', () => {
		expect(errorsOf({ attendee_count: '5' }).attendeeCount).toBe(
			'Oppmøte kan registreres når møtet har startet.'
		);
	});

	it('echoes the raw values on failure', () => {
		const result = parseEventForm(form({ title: '', venue_name: 'X' }), {
			mode: 'event',
			now: NOW,
			hasCover: false
		});
		expect(!result.ok && result.values.venue_name).toBe('X');
	});
});

describe('parseEventForm (past)', () => {
	const past = { date: '2026-02-01', start_time: '18:00', duration: '120', attendee_count: '10' };

	it('accepts a meeting that has started', () => {
		expect(parseEventForm(form(past), { mode: 'past', now: NOW, hasCover: false }).ok).toBe(true);
	});

	it('requires the start to be in the past', () => {
		expect(errorsOf({ ...past, date: '2026-04-15' }, 'past').date).toBe(
			'Et tidligere møte må ha startet.'
		);
	});

	it('requires an attendee count', () => {
		expect(errorsOf({ ...past, attendee_count: '' }, 'past').attendeeCount).toBe(
			'Skriv hvor mange som kom.'
		);
	});
});
