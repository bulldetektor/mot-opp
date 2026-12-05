import { describe, expect, it } from 'vitest';
import { getUser } from './get-user';

const stub = (result: unknown) => ({ auth: { getClaims: () => Promise.resolve(result) } }) as never;

describe('getUser', () => {
	it('returns id and email from the verified claims', async () => {
		const db = stub({ data: { claims: { sub: 'u1', email: 'a@example.no' } } });
		expect(await getUser(db)).toEqual({ id: 'u1', email: 'a@example.no' });
	});

	it('returns null without a session', async () => {
		expect(await getUser(stub({ data: null }))).toBeNull();
	});

	it('returns null on error', async () => {
		expect(await getUser(stub({ data: null, error: new Error('bad jwt') }))).toBeNull();
	});

	it('returns null when the claims have no email', async () => {
		expect(await getUser(stub({ data: { claims: { sub: 'u1' } } }))).toBeNull();
	});
});
