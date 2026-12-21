import { describe, expect, it } from 'vitest';
import { eventIcs } from './event-ics';
import type { EventDetails } from './types';

const event: EventDetails = {
	id: '6f1c2a4e-0000-4000-8000-000000000001',
	slug: 'julemote',
	title: 'Julemøte med lynforedrag',
	startsAt: '2026-12-13T17:00:00Z',
	endsAt: '2026-12-13T19:30:00Z',
	venueName: 'Kristiansund bibliotek',
	venueAddress: 'Kaibakken 1',
	venuePostalCode: '6509',
	venueCity: 'Kristiansund',
	directions: '',
	mapUrl: null,
	cancelled: false,
	historical: false,
	countLabel: null,
	cover: null,
	sequence: 0,
	updatedAt: '2026-12-01T08:00:00Z',
	forumSlug: 'ksuitf',
	forumName: 'KSU IT-Forum',
	descriptionHtml: '<p>Program</p>',
	descriptionText: 'Program'
};

const unfold = (ics: string) => ics.replace(/\r\n /g, '');

describe('eventIcs', () => {
	it('builds a calendar entry with a stable UID and the absolute meeting URL', () => {
		const ics = unfold(eventIcs(event, 'https://motopp.no', new Date('2026-11-29T12:00:00Z')));
		expect(ics).toContain('\r\nUID:6f1c2a4e-0000-4000-8000-000000000001@motopp\r\n');
		expect(ics).toContain('\r\nURL:https://motopp.no/ksuitf/julemote\r\n');
		expect(ics).toContain('\r\nX-WR-CALNAME:KSU IT-Forum\r\n');
		expect(ics).toContain(
			'\r\nLOCATION:Kristiansund bibliotek\\, Kaibakken 1\\, 6509 Kristiansund\r\n'
		);
		expect(ics).toContain('\r\nDESCRIPTION:Program\\n\\nhttps://motopp.no/ksuitf/julemote\r\n');
	});

	it('leaves out empty location parts', () => {
		const ics = unfold(
			eventIcs(
				{ ...event, venueAddress: '', venuePostalCode: '', venueCity: '' },
				'https://motopp.no',
				new Date('2026-11-29T12:00:00Z')
			)
		);
		expect(ics).toContain('\r\nLOCATION:Kristiansund bibliotek\r\n');
	});

	it('adds directions after the description', () => {
		const ics = unfold(
			eventIcs(
				{ ...event, directions: 'Inngang fra Kaibakken.\nMøterommet er i 2. etasje.' },
				'https://motopp.no',
				new Date('2026-11-29T12:00:00Z')
			)
		);
		expect(ics).toContain(
			'\r\nDESCRIPTION:Program\\n\\nSlik finner du fram: Inngang fra Kaibakken.\\nMøterommet er i 2. etasje.\\n\\nhttps://motopp.no/ksuitf/julemote\r\n'
		);
	});

	it('has no directions text when none is set', () => {
		const ics = eventIcs(event, 'https://motopp.no', new Date('2026-11-29T12:00:00Z'));
		expect(ics).not.toContain('Slik finner du fram');
	});
});
