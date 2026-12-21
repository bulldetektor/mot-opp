import { describe, expect, it } from 'vitest';
import { fakeDb } from '#shared/testing/fake-db.ts';
import { submitRsvp, withdrawRsvp } from './submit-rsvp.server';

const EVENT_ID = '11111111-1111-4111-8111-111111111111';

function formOf(fields: Record<string, string>) {
	const form = new FormData();
	for (const [key, value] of Object.entries(fields)) form.set(key, value);
	return form;
}

function dbAnswering(data: unknown, error: unknown = null) {
	return fakeDb({ rpc: () => ({ data, error }) });
}

describe('submitRsvp', () => {
	it('signs up with the anonymity choice and the name', async () => {
		const { db, rpcs } = dbAnswering('ok');
		const result = await submitRsvp(
			db,
			formOf({ event_id: EVENT_ID, anonymous: 'on', name: 'Kari' })
		);
		expect(result).toEqual({ ok: true });
		expect(rpcs).toEqual([
			{
				fn: 'rsvp',
				args: { p_event_id: EVENT_ID, p_going: true, p_anonymous: true, p_name: 'Kari' }
			}
		]);
	});

	it('is not anonymous when the checkbox is missing', async () => {
		const { db, rpcs } = dbAnswering('ok');
		await submitRsvp(db, formOf({ event_id: EVENT_ID, name: 'Kari' }));
		expect(rpcs[0]?.args).toMatchObject({ p_anonymous: false });
	});

	it.each([
		['closed', 'Påmeldingen er stengt.'],
		['name_required', 'Skriv inn navnet ditt.'],
		['invalid_name', 'Navnet kan ha maks 100 tegn.']
	])('maps %s to its message', async (status, message) => {
		const { db } = dbAnswering(status);
		expect(await submitRsvp(db, formOf({ event_id: EVENT_ID }))).toEqual({ ok: false, message });
	});

	it('omits a name of only non-ASCII whitespace (the database defaults it to null)', async () => {
		const { db, rpcs } = dbAnswering('ok');
		await submitRsvp(db, formOf({ event_id: EVENT_ID, name: '\u00a0\u00a0' }));
		expect(rpcs[0]?.args).not.toHaveProperty('p_name', expect.any(String));
	});

	it('throws on an unknown status', async () => {
		const { db } = dbAnswering('surprise');
		await expect(submitRsvp(db, formOf({ event_id: EVENT_ID }))).rejects.toThrow(
			'Unexpected RSVP status: surprise'
		);
	});

	it('flags not_found', async () => {
		const { db } = dbAnswering('not_found');
		const result = await submitRsvp(db, formOf({ event_id: EVENT_ID }));
		expect(result).toMatchObject({ ok: false, notFound: true });
	});

	it('answers not found without calling the database for a bad event id', async () => {
		const { db, rpcs } = dbAnswering('ok');
		const result = await submitRsvp(db, formOf({ event_id: 'abc' }));
		expect(result).toMatchObject({ ok: false, notFound: true });
		expect(rpcs).toEqual([]);
	});

	it('throws when the rpc fails', async () => {
		const { db } = dbAnswering(null, { code: 'PGRST000', message: 'down' });
		await expect(submitRsvp(db, formOf({ event_id: EVENT_ID }))).rejects.toThrow(
			'Could not save RSVP'
		);
	});
});

describe('withdrawRsvp', () => {
	it('withdraws with p_going false', async () => {
		const { db, rpcs } = dbAnswering('ok');
		expect(await withdrawRsvp(db, formOf({ event_id: EVENT_ID }))).toEqual({ ok: true });
		expect(rpcs[0]).toEqual({
			fn: 'rsvp',
			args: { p_event_id: EVENT_ID, p_going: false, p_anonymous: false, p_name: undefined }
		});
	});

	it('answers closed after the start', async () => {
		const { db } = dbAnswering('closed');
		expect(await withdrawRsvp(db, formOf({ event_id: EVENT_ID }))).toEqual({
			ok: false,
			message: 'Påmeldingen er stengt.'
		});
	});

	it('answers not found for a bad event id', async () => {
		const { db, rpcs } = dbAnswering('ok');
		expect(await withdrawRsvp(db, formOf({ event_id: 'x' }))).toMatchObject({ notFound: true });
		expect(rpcs).toEqual([]);
	});
});
