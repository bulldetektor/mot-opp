import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '#shared/supabase/client.ts';
import { requestMagicLink } from './request-magic-link.server';

const siteUrl = 'http://localhost:4173';

/** A stand-in for db.auth.signInWithOtp resolving to `error` (null = success). */
function dbWith(error: unknown) {
	const signInWithOtp = vi.fn().mockResolvedValue({ data: {}, error });
	return { db: { auth: { signInWithOtp } } as unknown as Db, signInWithOtp };
}

describe('requestMagicLink', () => {
	afterEach(() => vi.restoreAllMocks());

	it('sends a trimmed, lowercased address with a redirect to the confirmation page', async () => {
		const { db, signInWithOtp } = dbWith(null);
		await expect(requestMagicLink(db, ' Ola@Example.NO ', siteUrl, '/me')).resolves.toBe('sent');
		expect(signInWithOtp).toHaveBeenCalledWith({
			email: 'ola@example.no',
			options: {
				emailRedirectTo: 'http://localhost:4173/auth/confirm?next=%2Fme',
				shouldCreateUser: true
			}
		});
	});

	it('rejects an invalid address without calling Supabase', async () => {
		const { db, signInWithOtp } = dbWith(null);
		await expect(requestMagicLink(db, 'ikke-epost', siteUrl, '/me')).resolves.toBe('invalid_email');
		expect(signInWithOtp).not.toHaveBeenCalled();
	});

	it('maps HTTP 429 to rate_limited', async () => {
		const { db } = dbWith({ status: 429, code: 'over_request_rate_limit', message: 'Too many' });
		await expect(requestMagicLink(db, 'ola@example.no', siteUrl, '/me')).resolves.toBe(
			'rate_limited'
		);
	});

	it('maps the per-address limit to rate_limited', async () => {
		const { db } = dbWith({
			status: 429,
			code: 'over_email_send_rate_limit',
			message: 'For security purposes, you can only request this after 59 seconds.'
		});
		await expect(requestMagicLink(db, 'ola@example.no', siteUrl, '/me')).resolves.toBe(
			'rate_limited'
		);
	});

	it('answers sent for an unknown address, so the response reveals nothing', async () => {
		const log = vi.spyOn(console, 'error').mockImplementation(() => {});
		const { db } = dbWith({
			status: 422,
			code: 'otp_disabled',
			message: 'Signups not allowed for otp'
		});
		await expect(requestMagicLink(db, 'ukjent@example.no', siteUrl, '/me')).resolves.toBe('sent');
		expect(log).toHaveBeenCalledWith(expect.stringContaining('otp_disabled'));
		expect(log).not.toHaveBeenCalledWith(expect.stringContaining('ukjent@example.no'));
	});
});
