import { redirect } from '@sveltejs/kit';
import type { Handle } from '@sveltejs/kit/hooks';
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from '$app/env/private';
import { createDbClient } from '#shared/supabase/client.ts';

export const handle: Handle = async ({ event, resolve }) => {
	// Forum and meeting slugs are lowercase: normalise mixed-case URLs in one place,
	// keeping the query string (e.g. ?kilde=qr source tracking).
	const { pathname, search } = event.url;
	if (pathname !== pathname.toLowerCase() && !pathname.startsWith('/_app/')) {
		redirect(308, pathname.toLowerCase() + search);
	}

	event.locals.db = createDbClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
	return resolve(event);
};
