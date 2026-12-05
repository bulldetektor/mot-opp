import { error, redirect } from '@sveltejs/kit';
import { isForumSlug, parseSource } from '#features/join-forum';
import type { PageServerLoad } from './$types';

// Old or hand-typed address: the e-mailed link goes to /auth/confirm, which lands on
// /confirmed. Send the person to the join form.
export const load: PageServerLoad = ({ params, url }) => {
	// The param is decoded (%5C becomes a backslash): never build a redirect from it unchecked.
	if (!isForumSlug(params.forum)) error(404);
	const source = url.searchParams.get('source');
	const query = source === null ? '' : `?source=${parseSource(source)}`;
	redirect(303, `/${params.forum}/join${query}`);
};
