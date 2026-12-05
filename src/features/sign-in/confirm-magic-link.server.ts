import type { Db } from '#shared/supabase/client.ts';
import type { ConfirmResult } from './types';

/**
 * Signs in with the token hash from a sign-in link (sets the session cookies).
 * Answers `rate_limited` when Auth refuses for its per-IP limit (the link is still
 * good: try again shortly), and `invalid` when the link is used, expired or tampered
 * with.
 */
export async function confirmMagicLink(db: Db, tokenHash: string): Promise<ConfirmResult> {
	if (!tokenHash) return 'invalid';
	const { error } = await db.auth.verifyOtp({ token_hash: tokenHash, type: 'email' });
	if (!error) return 'signed_in';

	// In production every request comes from the Worker's IP, so visitors share the limit.
	if (error.status === 429) return 'rate_limited';

	// 4xx is a used, expired or tampered link. Anything else (5xx, or no status for a
	// network failure) is ours to look at. Status and code only: messages can contain
	// the address.
	if (!error.status || error.status >= 500) {
		console.error(`Could not verify sign-in link: ${error.status} ${error.code}`);
	}
	return 'invalid';
}
