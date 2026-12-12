import { describe, expect, it } from 'vitest';
import { parseEventForm } from '#shared/event-form/parse-event-form.ts';
import { emptyFormValues, formValuesOf } from './form-values';
import type { AdminEvent } from './types';

const event: AdminEvent = {
	id: '22222222-2222-4222-8222-222222222222',
	slug: 'julemote',
	title: 'Julemøte',
	startsAt: '2026-12-17T17:00:00.000Z',
	endsAt: '2026-12-17T17:30:00.000Z',
	status: 'draft',
	isHistorical: false,
	attendeeCount: 0,
	publishedAt: null,
	venueName: 'Biblioteket',
	venueAddress: '',
	venuePostalCode: '',
	venueCity: '',
	directions: '',
	mapUrl: null,
	description: { type: 'doc', content: [{ type: 'paragraph' }] },
	coverPath: null,
	coverAlt: ''
};

describe('formValuesOf', () => {
	it('shows date and start in Oslo time (winter and summer) and keeps a count of 0', () => {
		expect(formValuesOf(event)).toEqual({
			title: 'Julemøte',
			date: '2026-12-17',
			start_time: '18:00',
			duration: '30',
			venue_name: 'Biblioteket',
			venue_address: '',
			venue_postal_code: '',
			venue_city: '',
			directions: '',
			map_url: '',
			description: '{"type":"doc","content":[{"type":"paragraph"}]}',
			cover_alt: '',
			remove_cover: '',
			attendee_count: '0'
		});
	});

	it('leaves the count empty when there is none', () => {
		expect(formValuesOf({ ...event, attendeeCount: null }).attendee_count).toBe('');
	});
});

describe('formValuesOf (summer time and odd lengths)', () => {
	it('shows summer start in Oslo time', () => {
		const values = formValuesOf({
			...event,
			startsAt: '2026-07-01T16:00:00.000Z',
			endsAt: '2026-07-01T17:00:00.000Z'
		});
		expect(values).toMatchObject({ date: '2026-07-01', start_time: '18:00', duration: '60' });
	});

	it('round-trips an odd start and length through the form parser', () => {
		const odd = {
			...event,
			startsAt: '2026-12-17T17:10:00.000Z',
			endsAt: '2026-12-17T20:30:00.000Z',
			attendeeCount: null,
			venuePostalCode: '6509',
			venueCity: 'Kristiansund',
			directions: 'Ta trappa.'
		};
		const values = formValuesOf(odd);
		expect(values).toMatchObject({
			start_time: '18:10',
			duration: '200',
			venue_postal_code: '6509',
			venue_city: 'Kristiansund',
			directions: 'Ta trappa.'
		});
		const data = new FormData();
		for (const [key, value] of Object.entries(values)) data.set(key, value);
		const parsed = parseEventForm(data, {
			mode: 'event',
			now: new Date('2026-12-01T00:00:00Z'),
			hasCover: false
		});
		expect(parsed).toMatchObject({
			ok: true,
			input: { startsAt: odd.startsAt, endsAt: odd.endsAt }
		});
	});
});

describe('emptyFormValues', () => {
	it('starts with an empty document the editor can load', () => {
		expect(JSON.parse(emptyFormValues().description)).toEqual({
			type: 'doc',
			content: [{ type: 'paragraph' }]
		});
	});
});
