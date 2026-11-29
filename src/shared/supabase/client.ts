import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from './database.types.ts';

export type Db = SupabaseClient<Database>;

/**
 * A stateless Supabase client for one server request. Use the publishable key:
 * RLS and column grants decide what it can read.
 */
export function createDbClient(url: string, key: string): Db {
	return createClient<Database>(url, key, {
		auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
		// Fail fast: a visitor should see the error page within seconds, not after
		// supabase-js's default retries with backoff (~15 s when the DB is down).
		db: { retry: false, timeout: 5_000 }
	});
}
