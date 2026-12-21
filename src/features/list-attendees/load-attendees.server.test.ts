import { describe, expect, it, vi } from 'vitest';
import type { Db } from '#shared/supabase/client.ts';
import { loadAttendees } from './load-attendees.server';

const ID = '11111111-1111-4111-8111-111111111111';

function fakeDb(event: unknown, rows: unknown = []) {
	const maybeSingle = vi.fn().mockResolvedValue({ data: event, error: null });
	const eq = vi.fn();
	const chain = { eq, maybeSingle };
	eq.mockReturnValue(chain);
	const from = vi.fn().mockReturnValue({ select: vi.fn().mockReturnValue(chain) });
	const rpc = vi.fn().mockResolvedValue({ data: rows, error: null });
	return { db: { from, rpc } as unknown as Db, from, rpc };
}

describe('loadAttendees', () => {
	it('returns null without querying for an id that is not a uuid', async () => {
		const { db, from, rpc } = fakeDb(null);
		await expect(loadAttendees(db, 'forum', 'abc')).resolves.toBeNull();
		expect(from).not.toHaveBeenCalled();
		expect(rpc).not.toHaveBeenCalled();
	});

	it('returns null and makes no rpc call when the meeting is not in the forum', async () => {
		const { db, rpc } = fakeDb(null);
		await expect(loadAttendees(db, 'forum', ID)).resolves.toBeNull();
		expect(rpc).not.toHaveBeenCalled();
	});

	it('maps rpc rows to attendees', async () => {
		const { db, rpc } = fakeDb(
			{ id: ID, slug: 'mote', title: 'Møte', starts_at: '2026-06-01T16:00:00Z' },
			[
				{
					name: 'Kari',
					email: 'kari@example.test',
					company: null,
					is_anonymous: true,
					responded_at: '2026-05-01T10:00:00Z'
				}
			]
		);
		const result = await loadAttendees(db, 'forum', ID);
		expect(rpc).toHaveBeenCalledWith('event_attendee_list', { p_event_id: ID });
		expect(result).toEqual({
			event: { id: ID, slug: 'mote', title: 'Møte', startsAt: '2026-06-01T16:00:00Z' },
			attendees: [
				{
					name: 'Kari',
					email: 'kari@example.test',
					company: null,
					anonymous: true,
					respondedAt: '2026-05-01T10:00:00Z'
				}
			]
		});
	});
});
