import type { Db } from '#shared/supabase/client.ts';
import type { RequestResult } from './types';

// Basic shape only: something@domain.tld, no spaces. Auth decides the rest.
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * E-mails a sign-in link to `email` that opens our confirmation page and then goes to
 * `next` (a safe path). Creates the user on first sign-in. Answers `sent` for every
 * address Auth does not refuse for rate limits, so the answer never reveals whether
 * an address is known.
 */
export async function requestMagicLink(
	db: Db,
	email: string,
	siteUrl: string,
	next: string
): Promise<RequestResult> {
	const address = email.trim().toLowerCase();
	if (address.length > 254 || !EMAIL_PATTERN.test(address)) return 'invalid_email';

	const { error } = await db.auth.signInWithOtp({
		email: address,
		options: {
			// Not encodeURIComponent: the e-mail template takes everything after "?next=" as
			// one value and query-escapes it itself (supabase/templates/magic-link.html).
			emailRedirectTo: `${siteUrl}/auth/confirm?next=${encodeURI(next)}`,
			shouldCreateUser: true
		}
	});
	if (!error) return 'sent';

	// 429 covers both the per-IP request limit and the per-address e-mail limit.
	if (error.status === 429 || error.code === 'over_email_send_rate_limit') return 'rate_limited';

	// Status and code only: Auth's messages can contain the address.
	console.error(`Could not send sign-in link: ${error.status} ${error.code}`);
	return 'sent';
}
