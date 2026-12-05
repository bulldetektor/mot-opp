import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '#shared/supabase/client.ts';
import { confirmMagicLink } from './confirm-magic-link.server';

/** A stand-in for db.auth.verifyOtp resolving to `error` (null = success). */
function dbWith(error: unknown) {
	const verifyOtp = vi.fn().mockResolvedValue({ data: {}, error });
	return { db: { auth: { verifyOtp } } as unknown as Db, verifyOtp };
}

describe('confirmMagicLink', () => {
	afterEach(() => vi.restoreAllMocks());

	it('signs in with the token hash', async () => {
		const { db, verifyOtp } = dbWith(null);
		await expect(confirmMagicLink(db, 'abc')).resolves.toBe('signed_in');
		expect(verifyOtp).toHaveBeenCalledWith({ token_hash: 'abc', type: 'email' });
	});

	it('is invalid when Supabase rejects the token (used or expired)', async () => {
		const { db } = dbWith({ status: 403, code: 'otp_expired', message: 'expired' });
		await expect(confirmMagicLink(db, 'abc')).resolves.toBe('invalid');
	});

	it('is rate_limited on HTTP 429, so the visitor can press the button again', async () => {
		// All visitors share the Worker's IP, and Auth limits token verifications per IP.
		const log = vi.spyOn(console, 'error').mockImplementation(() => {});
		const { db } = dbWith({ status: 429, code: 'over_request_rate_limit', message: 'Too many' });
		await expect(confirmMagicLink(db, 'abc')).resolves.toBe('rate_limited');
		expect(log).not.toHaveBeenCalled();
	});

	it('does not log a rejected token: that is the visitor, not us', async () => {
		const log = vi.spyOn(console, 'error').mockImplementation(() => {});
		const { db } = dbWith({ status: 403, code: 'otp_expired', message: 'expired' });
		await confirmMagicLink(db, 'abc');
		expect(log).not.toHaveBeenCalled();
	});

	it('logs status and code only when Auth fails unexpectedly (5xx or network)', async () => {
		const log = vi.spyOn(console, 'error').mockImplementation(() => {});
		const { db } = dbWith({ status: 500, code: 'unexpected_failure', message: 'ola@example.no' });
		await expect(confirmMagicLink(db, 'abc')).resolves.toBe('invalid');
		expect(log).toHaveBeenCalledWith('Could not verify sign-in link: 500 unexpected_failure');

		log.mockClear();
		const offline = dbWith({ status: 0, name: 'AuthRetryableFetchError', message: 'fetch failed' });
		await confirmMagicLink(offline.db, 'abc');
		expect(log).toHaveBeenCalledWith('Could not verify sign-in link: 0 undefined');
		expect(JSON.stringify(log.mock.calls)).not.toContain('ola@');
	});

	it('is invalid without a token, without calling Supabase', async () => {
		const { db, verifyOtp } = dbWith(null);
		await expect(confirmMagicLink(db, '')).resolves.toBe('invalid');
		expect(verifyOtp).not.toHaveBeenCalled();
	});
});
