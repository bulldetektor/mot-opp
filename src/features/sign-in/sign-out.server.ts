import type { Db } from '#shared/supabase/client.ts';

/**
 * Ends the session everywhere (revokes the refresh tokens) and clears the session
 * cookies. If Auth cannot revoke, the cookies are still cleared, so the visitor is
 * always signed out in this browser.
 */
export async function signOut(db: Db): Promise<void> {
	const { error } = await db.auth.signOut();
	if (!error) return;
	// Status and code only: Auth's messages can contain the address.
	console.error(`Could not revoke session: ${error.status} ${error.code}`);
	await db.auth.signOut({ scope: 'local' });
}
