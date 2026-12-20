import { describe, expect, it } from 'vitest';
import { fakeDb, type QueryCall } from '#shared/testing/fake-db.ts';
import { loadRsvpPanel } from './rsvp-panel.server';

const EVENT_ID = '11111111-1111-4111-8111-111111111111';

function dbWith(answers: { rsvp?: unknown; profile?: unknown; attendees?: unknown[] }) {
	return fakeDb({
		query: (call: QueryCall) =>
			call.table === 'rsvps'
				? { data: answers.rsvp ?? null, error: null }
				: { data: answers.profile ?? { name: 'Kari' }, error: null },
		rpc: () => ({ data: answers.attendees ?? [], error: null })
	});
}

describe('loadRsvpPanel', () => {
	it('asks nothing when signed out', async () => {
		const { db, queries, rpcs } = dbWith({});
		expect(await loadRsvpPanel(db, null, EVENT_ID, true)).toEqual({ signedIn: false });
		expect(queries).toEqual([]);
		expect(rpcs).toEqual([]);
	});

	it('does not load the attendees when names are hidden', async () => {
		const { db, rpcs } = dbWith({ rsvp: { is_anonymous: true } });
		const panel = await loadRsvpPanel(db, 'u1', EVENT_ID, false);
		expect(rpcs).toEqual([]);
		expect(panel).toEqual({
			signedIn: true,
			mine: { anonymous: true },
			needsName: false,
			attendees: []
		});
	});

	it('maps the attendees when names are visible', async () => {
		const { db, rpcs } = dbWith({
			attendees: [
				{ name: 'Kari', is_self: true, is_anonymous: false },
				{ name: null, is_self: false, is_anonymous: true }
			]
		});
		const panel = await loadRsvpPanel(db, 'u1', EVENT_ID, true);
		expect(rpcs).toEqual([{ fn: 'event_attendees_public', args: { p_event_id: EVENT_ID } }]);
		expect(panel).toMatchObject({
			mine: null,
			attendees: [
				{ name: 'Kari', isSelf: true, isAnonymous: false },
				{ name: null, isSelf: false, isAnonymous: true }
			]
		});
	});

	it('needs a name when the profile name is empty', async () => {
		const { db } = dbWith({ profile: { name: '' } });
		expect(await loadRsvpPanel(db, 'u1', EVENT_ID, false)).toMatchObject({ needsName: true });
	});

	it('throws when a query fails', async () => {
		const { db } = fakeDb({ query: () => ({ data: null, error: { code: 'X', message: 'down' } }) });
		await expect(loadRsvpPanel(db, 'u1', EVENT_ID, false)).rejects.toThrow('Could not load RSVP');
	});
});
