import type { Handle } from '@sveltejs/kit/hooks';
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from '$app/env/private';
import { createDbClient } from '#shared/supabase/client.ts';

export const handle: Handle = async ({ event, resolve }) => {
	event.locals.db = createDbClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
	return resolve(event);
};
