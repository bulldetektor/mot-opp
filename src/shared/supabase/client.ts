import { createServerClient } from '@supabase/ssr';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from './database.types.ts';

export type Db = SupabaseClient<Database>;

type CookieOptions = Record<string, unknown>;

/**
 * A Supabase client for one server request. Use the publishable key: RLS and column
 * grants decide what it can read. The session lives in cookies (read from `cookies`,
 * written back through `cookies.set`); `setHeaders` receives the no-store cache
 * headers that must accompany any session cookie, each header at most once per
 * client (SvelteKit's setHeaders throws on a repeat, and the session can be written
 * twice in one request: a token refresh in the hook, then sign-in or sign-out in an
 * action). `secure` marks the cookies https-only: pass false only for
 * http://localhost.
 */
export function createRequestDb(
	url: string,
	key: string,
	cookies: {
		getAll(): { name: string; value: string }[];
		set(name: string, value: string, options: CookieOptions): void;
	},
	setHeaders: (headers: Record<string, string>) => void,
	secure: boolean
): Db {
	const headersSent = new Set<string>();
	return createServerClient<Database>(url, key, {
		cookies: {
			getAll: () => cookies.getAll(),
			setAll: (toSet, headers) => {
				for (const { name, value, options } of toSet) {
					cookies.set(name, value, {
						...options,
						path: '/',
						httpOnly: true,
						secure,
						sameSite: 'lax'
					});
				}
				const fresh = Object.entries(headers).filter(
					([name]) => !headersSent.has(name.toLowerCase())
				);
				for (const [name] of fresh) headersSent.add(name.toLowerCase());
				setHeaders(Object.fromEntries(fresh));
			}
		},
		// Fail fast: a visitor should see the error page within seconds, not after
		// supabase-js's default retries with backoff (~15 s when the DB is down).
		db: { retry: false, timeout: 5_000 }
	});
}
