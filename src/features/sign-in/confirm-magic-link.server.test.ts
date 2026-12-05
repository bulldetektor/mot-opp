import { describe, expect, it, vi } from 'vitest';
import type { Db } from '#shared/supabase/client.ts';
import { confirmMagicLink } from './confirm-magic-link.server';

/** A stand-in for db.auth.verifyOtp resolving to `error` (null = success). */
function dbWith(error: unknown) {
	const verifyOtp = vi.fn().mockResolvedValue({ data: {}, error });
	return { db: { auth: { verifyOtp } } as unknown as Db, verifyOtp };
}

describe('confirmMagicLink', () => {
	it('signs in with the token hash', async () => {
		const { db, verifyOtp } = dbWith(null);
		await expect(confirmMagicLink(db, 'abc')).resolves.toBe('signed_in');
		expect(verifyOtp).toHaveBeenCalledWith({ token_hash: 'abc', type: 'email' });
	});

	it('is invalid when Supabase rejects the token (used or expired)', async () => {
		const { db } = dbWith({ status: 403, code: 'otp_expired', message: 'expired' });
		await expect(confirmMagicLink(db, 'abc')).resolves.toBe('invalid');
	});

	it('is invalid without a token, without calling Supabase', async () => {
		const { db, verifyOtp } = dbWith(null);
		await expect(confirmMagicLink(db, '')).resolves.toBe('invalid');
		expect(verifyOtp).not.toHaveBeenCalled();
	});
});
