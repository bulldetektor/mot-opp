// See https://svelte.dev/docs/kit/types#app.d.ts
// for information about these interfaces
import type { Db } from '#shared/supabase/client.ts';

declare global {
	namespace App {
		// interface Error {}
		interface Locals {
			db: Db;
			user: { id: string; email: string } | null;
			/** event.setHeaders, but each header at most once per request (later repeats are skipped). */
			setHeadersOnce: (headers: Record<string, string>) => void;
		}
		// interface PageData {}
		// interface PageState {}
		// interface Platform {}
	}
}

export {};
