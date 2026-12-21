import { describe, expect, it, vi } from 'vitest';
import type { Db } from '#shared/supabase/client.ts';
import { loadGoingCounts } from './going-counts.server';

function dbRpc(result: { data: unknown; error: unknown }) {
	const rpc = vi.fn().mockResolvedValue(result);
	return { db: { rpc } as unknown as Db, rpc };
}

describe('loadGoingCounts', () => {
	it('maps rows to a Map keyed by event id', async () => {
		const { db, rpc } = dbRpc({
			data: [
				{ event_id: 'a', going: 3 },
				{ event_id: 'b', going: 1 }
			],
			error: null
		});
		const counts = await loadGoingCounts(db, ['a', 'b', 'c']);
		expect(rpc).toHaveBeenCalledWith('event_rsvp_counts', { p_event_ids: ['a', 'b', 'c'] });
		expect(counts).toEqual(
			new Map([
				['a', 3],
				['b', 1]
			])
		);
	});

	it('makes no call for an empty list', async () => {
		const { db, rpc } = dbRpc({ data: [], error: null });
		await expect(loadGoingCounts(db, [])).resolves.toEqual(new Map());
		expect(rpc).not.toHaveBeenCalled();
	});

	it('throws when the rpc fails', async () => {
		const { db } = dbRpc({ data: null, error: { code: 'PGRST000', message: 'down' } });
		await expect(loadGoingCounts(db, ['a'])).rejects.toThrow('Could not load RSVP counts');
	});
});
