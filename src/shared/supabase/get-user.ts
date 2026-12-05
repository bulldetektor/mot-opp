import type { Db } from './client.ts';

export type SessionUser = { id: string; email: string };

/**
 * The signed-in user from the session cookie's verified claims, or null. Without a
 * session cookie no network call is made.
 */
export async function getUser(db: {
	auth: Pick<Db['auth'], 'getClaims'>;
}): Promise<SessionUser | null> {
	const { data, error } = await db.auth.getClaims();
	const claims = data?.claims;
	if (error || !claims?.sub || typeof claims.email !== 'string') return null;
	return { id: claims.sub, email: claims.email };
}
