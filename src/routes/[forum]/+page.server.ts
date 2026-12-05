import { error } from '@sveltejs/kit';
import { PUBLIC_TURNSTILE_SITE_KEY } from '$app/env/public';
import { loadForumPage } from '#features/view-forum/server';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, params }) => {
	const page = await loadForumPage(locals.db, params.forum, new Date());
	if (!page) {
		error(404);
	}
	return { ...page, siteKey: PUBLIC_TURNSTILE_SITE_KEY, signedIn: locals.user !== null };
};
