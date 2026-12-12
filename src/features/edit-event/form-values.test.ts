import { describe, expect, it } from 'vitest';
import { emptyFormValues, formValuesOf } from './form-values';
import type { AdminEvent } from './types';

const event: AdminEvent = {
	id: '22222222-2222-4222-8222-222222222222',
	slug: 'julemote',
	title: 'Julemøte',
	startsAt: '2026-12-17T17:00:00.000Z',
	endsAt: '2026-07-01T16:30:00.000Z',
	status: 'draft',
	isHistorical: false,
	attendeeCount: 0,
	publishedAt: null,
	venueName: 'Biblioteket',
	venueAddress: '',
	mapUrl: null,
	description: { type: 'doc', content: [{ type: 'paragraph' }] },
	coverPath: null,
	coverAlt: ''
};

describe('formValuesOf', () => {
	it('shows times in Oslo time (winter and summer) and keeps a count of 0', () => {
		expect(formValuesOf(event)).toEqual({
			title: 'Julemøte',
			slug: 'julemote',
			starts_at: '2026-12-17T18:00',
			ends_at: '2026-07-01T18:30',
			venue_name: 'Biblioteket',
			venue_address: '',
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

describe('emptyFormValues', () => {
	it('starts with an empty document the editor can load', () => {
		expect(JSON.parse(emptyFormValues().description)).toEqual({
			type: 'doc',
			content: [{ type: 'paragraph' }]
		});
	});
});
