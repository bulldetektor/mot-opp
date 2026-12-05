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
				emailRedirectTo: 'http://localhost:4173/auth/confirm?next=/me',
				shouldCreateUser: true
			}
		});
	});

	it('puts next into the redirect unescaped: the e-mail template escapes it once', async () => {
		// The template takes everything after "?next=" as one value, so & and ? stay in it.
		const { db, signInWithOtp } = dbWith(null);
		await requestMagicLink(db, 'ola@example.no', siteUrl, '/ksuitf/søk?a=1&b=2');
		const [{ options }] = signInWithOtp.mock.calls[0] as [{ options: { emailRedirectTo: string } }];
		expect(options.emailRedirectTo).toBe(
			'http://localhost:4173/auth/confirm?next=/ksuitf/s%C3%B8k?a=1&b=2'
		);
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
	});

	it('logs status and code only: Auth messages can contain the address', async () => {
		const log = vi.spyOn(console, 'error').mockImplementation(() => {});
		const { db } = dbWith({
			status: 400,
			code: 'email_address_invalid',
			message: 'Email address "ukjent@example.no" is invalid'
		});
		await requestMagicLink(db, 'ukjent@example.no', siteUrl, '/me');
		expect(log).toHaveBeenCalledWith('Could not send sign-in link: 400 email_address_invalid');
	});
});
