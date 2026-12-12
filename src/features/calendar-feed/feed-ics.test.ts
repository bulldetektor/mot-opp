import { describe, expect, it } from 'vitest';
import { feedIcs, type FeedRow } from './feed-ics';

const rows: FeedRow[] = [
	{
		id: '6f1c2a4e-0000-4000-8000-000000000001',
		slug: 'julemote',
		title: 'Julemøte',
		starts_at: '2026-12-13T17:00:00Z',
		ends_at: '2026-12-13T19:30:00Z',
		venue_name: 'Biblioteket',
		venue_address: 'Kaibakken 1',
		venue_postal_code: '6509',
		venue_city: 'Kristiansund',
		directions: 'Inngang fra Kaibakken.',
		description_json: { type: 'doc', content: [] },
		status: 'published',
		sequence: 0,
		updated_at: '2026-12-01T08:00:00Z'
	},
	{
		id: '6f1c2a4e-0000-4000-8000-000000000002',
		slug: 'avlyst',
		title: 'Avlyst',
		starts_at: '2026-12-20T17:00:00Z',
		ends_at: '2026-12-20T19:00:00Z',
		venue_name: '',
		venue_address: '',
		venue_postal_code: '',
		venue_city: '',
		directions: '',
		description_json: { type: 'doc', content: [] },
		status: 'cancelled',
		sequence: 2,
		updated_at: '2026-12-02T08:00:00Z'
	}
];

const unfold = (ics: string) => ics.replace(/\r\n /g, '');

describe('feedIcs', () => {
	it('uses the same UID and URL scheme as the single-meeting download', () => {
		const ics = unfold(
			feedIcs('KSU IT-Forum', 'ksuitf', rows, 'https://motopp.no', new Date('2026-11-29T12:00:00Z'))
		);
		expect(ics).toContain('\r\nUID:6f1c2a4e-0000-4000-8000-000000000001@motopp\r\n');
		expect(ics).toContain('\r\nURL:https://motopp.no/ksuitf/julemote\r\n');
		expect(ics).toContain('\r\nX-WR-CALNAME:KSU IT-Forum (MøtOpp)\r\n');
	});

	it('includes every meeting and marks cancelled ones', () => {
		const ics = feedIcs('KSU IT-Forum', 'ksuitf', rows, 'https://motopp.no', new Date());
		expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(2);
		expect(ics).toContain('\r\nSTATUS:CANCELLED\r\n');
	});

	it('builds the location and directions like the single-meeting download', () => {
		const ics = unfold(feedIcs('KSU IT-Forum', 'ksuitf', rows, 'https://motopp.no', new Date()));
		expect(ics).toContain('\r\nLOCATION:Biblioteket\\, Kaibakken 1\\, 6509 Kristiansund\r\n');
		expect(ics).toContain('Slik finner du fram: Inngang fra Kaibakken.');
		expect(ics.match(/Slik finner du fram/g)).toHaveLength(1);
	});
});
