import { describe, expect, it } from 'vitest';
import { icsLocation } from './location.ts';

describe('icsLocation', () => {
	it('joins venue name, street and postal line', () => {
		expect(
			icsLocation({
				venueName: 'Kristiansund bibliotek',
				venueAddress: 'Kaibakken 1',
				venuePostalCode: '6509',
				venueCity: 'Kristiansund'
			})
		).toBe('Kristiansund bibliotek, Kaibakken 1, 6509 Kristiansund');
	});

	it('leaves out the empty parts', () => {
		expect(
			icsLocation({
				venueName: '',
				venueAddress: 'Kaibakken 1',
				venuePostalCode: '',
				venueCity: 'Kristiansund'
			})
		).toBe('Kaibakken 1, Kristiansund');
	});

	it('is empty when everything is empty', () => {
		expect(
			icsLocation({ venueName: '', venueAddress: '', venuePostalCode: '', venueCity: '' })
		).toBe('');
	});
});
