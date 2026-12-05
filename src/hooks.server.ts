import { redirect } from '@sveltejs/kit';
import type { Handle } from '@sveltejs/kit/hooks';
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from '$app/env/private';
import { createRequestDb } from '#shared/supabase/client.ts';
import { getUser } from '#shared/supabase/get-user.ts';
import { lowercaseRedirectTarget } from '#shared/url/lowercase-redirect.ts';

export const handle: Handle = async ({ event, resolve }) => {
	// Forum and meeting slugs are lowercase: normalise mixed-case URLs in one place,
	// keeping the query string (e.g. ?kilde=qr source tracking).
	const target = lowercaseRedirectTarget(event.url);
	if (target) {
		redirect(308, target);
	}

	const { protocol, hostname } = event.url;
	event.locals.db = createRequestDb(
		SUPABASE_URL,
		SUPABASE_PUBLISHABLE_KEY,
		{
			getAll: () => event.cookies.getAll(),
			set: (name, value, options) => event.cookies.set(name, value, { ...options, path: '/' })
		},
		(headers) => event.setHeaders(headers),
		!(protocol === 'http:' && hostname === 'localhost')
	);
	event.locals.user = await getUser(event.locals.db);
	return resolve(event);
};
