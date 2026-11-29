import { redirect } from '@sveltejs/kit';
import type { Handle } from '@sveltejs/kit/hooks';
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from '$app/env/private';
import { createDbClient } from '#shared/supabase/client.ts';
import { lowercaseRedirectTarget } from '#shared/url/lowercase-redirect.ts';

export const handle: Handle = async ({ event, resolve }) => {
	// Forum and meeting slugs are lowercase: normalise mixed-case URLs in one place,
	// keeping the query string (e.g. ?kilde=qr source tracking).
	const target = lowercaseRedirectTarget(event.url);
	if (target) {
		redirect(308, target);
	}

	event.locals.db = createDbClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
	return resolve(event);
};
