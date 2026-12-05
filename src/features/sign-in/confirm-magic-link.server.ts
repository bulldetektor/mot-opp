import type { Db } from '#shared/supabase/client.ts';

/**
 * Signs in with the token hash from a sign-in link (sets the session cookies), or
 * answers `invalid` when the link is used, expired or tampered with.
 */
export async function confirmMagicLink(
	db: Db,
	tokenHash: string
): Promise<'signed_in' | 'invalid'> {
	if (!tokenHash) return 'invalid';
	const { error } = await db.auth.verifyOtp({ token_hash: tokenHash, type: 'email' });
	return error ? 'invalid' : 'signed_in';
}
