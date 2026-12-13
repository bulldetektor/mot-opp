import { describe, expect, it } from 'vitest';
import { eventColumns } from './event-columns';
import type { EventInput } from './types';

const input: EventInput = {
	title: 'Årsmøtet',
	startsAt: '2024-03-14T17:00:00.000Z',
	endsAt: '2024-03-14T19:00:00.000Z',
	venueName: 'Biblioteket',
	venueAddress: 'Kaibakken 1',
	venuePostalCode: '6509',
	venueCity: 'Kristiansund',
	directions: 'Inngang fra Kaibakken.',
	mapUrl: 'https://x.no/a',
	description: { type: 'doc', content: [{ type: 'paragraph' }] },
	coverAlt: 'Salen',
	removeCover: false,
	attendeeCount: 41
};

describe('eventColumns', () => {
	it('maps the form input to the columns that create and update share', () => {
		expect(eventColumns(input)).toEqual({
			title: 'Årsmøtet',
			starts_at: '2024-03-14T17:00:00.000Z',
			ends_at: '2024-03-14T19:00:00.000Z',
			venue_name: 'Biblioteket',
			venue_address: 'Kaibakken 1',
			venue_postal_code: '6509',
			venue_city: 'Kristiansund',
			directions: 'Inngang fra Kaibakken.',
			map_url: 'https://x.no/a',
			description_json: { type: 'doc', content: [{ type: 'paragraph' }] },
			manual_attendee_count: 41
		});
	});
});
