import { describe, expect, it } from 'vitest';
import { parseEventForm } from './parse-event-form';

const NOW = new Date('2026-03-01T12:00:00Z');

function form(fields: Record<string, string | File> = {}): FormData {
	const base: Record<string, string | File> = {
		title: 'Sikkerhet i skyen',
		slug: 'sikkerhet-i-skyen',
		starts_at: '2026-04-15T18:00',
		ends_at: '2026-04-15T20:00',
		venue_name: 'Rådhuset',
		venue_address: 'Rådhusgata 1',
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
				slug: 'sikkerhet-i-skyen',
				startsAt: '2026-04-15T16:00:00.000Z',
				endsAt: '2026-04-15T18:00:00.000Z',
				venueName: 'Rådhuset',
				venueAddress: 'Rådhusgata 1',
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

	it('requires a title and a slug', () => {
		expect(errorsOf({ title: ' ' }).title).toBe('Skriv en tittel.');
		expect(errorsOf({ slug: '' }).slug).toBe('Skriv en adresse.');
	});

	it('rejects reserved and malformed slugs', () => {
		expect(errorsOf({ slug: 'Admin' }).slug).toBe('Denne adressen er reservert.');
		expect(errorsOf({ slug: 'admin' }).slug).toBe('Denne adressen er reservert.');
		expect(errorsOf({ slug: 'join' }).slug).toBe('Denne adressen er reservert.');
		expect(errorsOf({ slug: 'calendar' }).slug).toBe('Denne adressen er reservert.');
		expect(errorsOf({ slug: 'a--b' }).slug).toBe('Bruk små bokstaver, tall og bindestrek.');
	});

	it('limits a typed slug to 60 characters', () => {
		expect(errorsOf({ slug: 'a'.repeat(61) }).slug).toBe('Adressen kan være høyst 60 tegn.');
		const ok = parseEventForm(form({ slug: 'a'.repeat(60) }), {
			mode: 'event',
			now: NOW,
			hasCover: false
		});
		expect(ok.ok).toBe(true);
	});

	it('validates the times', () => {
		expect(errorsOf({ starts_at: '' }).startsAt).toBe('Velg starttidspunkt.');
		expect(errorsOf({ ends_at: '2026-04-15T18:00' }).endsAt).toBe('Slutt må være etter start.');
		expect(errorsOf({ starts_at: '2027-03-28T02:30', ends_at: '2027-03-28T04:00' }).startsAt).toBe(
			'Tidspunktet finnes ikke (sommertid).'
		);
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
		const past = { starts_at: '2026-02-01T18:00', ends_at: '2026-02-01T20:00' };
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
		const past = { starts_at: '2026-02-01T18:00', ends_at: '2026-02-01T20:00' };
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
	const past = { starts_at: '2026-02-01T18:00', ends_at: '2026-02-01T20:00', attendee_count: '10' };

	it('accepts a meeting that has started', () => {
		expect(parseEventForm(form(past), { mode: 'past', now: NOW, hasCover: false }).ok).toBe(true);
	});

	it('requires the start to be in the past', () => {
		expect(
			errorsOf({ ...past, starts_at: '2026-04-15T18:00', ends_at: '2026-04-15T20:00' }, 'past')
				.startsAt
		).toBe('Et tidligere møte må ha startet.');
	});

	it('requires an attendee count', () => {
		expect(errorsOf({ ...past, attendee_count: '' }, 'past').attendeeCount).toBe(
			'Skriv hvor mange som kom.'
		);
	});
});
