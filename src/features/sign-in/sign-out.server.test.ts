import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '#shared/supabase/client.ts';
import { signOut } from './sign-out.server';

function dbWith(...errors: unknown[]) {
	const fn = vi.fn();
	for (const error of errors) fn.mockResolvedValueOnce({ error });
	return { db: { auth: { signOut: fn } } as unknown as Db, signOutCall: fn };
}

describe('signOut', () => {
	afterEach(() => vi.restoreAllMocks());

	it('signs out everywhere', async () => {
		const { db, signOutCall } = dbWith(null);
		await signOut(db);
		expect(signOutCall).toHaveBeenCalledTimes(1);
		expect(signOutCall).toHaveBeenCalledWith();
	});

	it('still clears the local session when Auth cannot be reached', async () => {
		const log = vi.spyOn(console, 'error').mockImplementation(() => {});
		const { db, signOutCall } = dbWith(
			{ status: 500, code: 'unexpected_failure', message: 'user ola@example.no: down' },
			null
		);
		await signOut(db);
		expect(signOutCall).toHaveBeenLastCalledWith({ scope: 'local' });
		expect(log).toHaveBeenCalledWith('Could not revoke session: 500 unexpected_failure');
	});
});
