import { redirect } from '@sveltejs/kit';
import { parseSource } from '#features/join-forum';
import type { PageServerLoad } from './$types';

// Old or hand-typed address: the e-mailed link goes to /auth/confirm, which lands on
// /confirmed. Send the person to the join form.
export const load: PageServerLoad = ({ params, url }) => {
	const source = url.searchParams.get('source');
	const query = source === null ? '' : `?source=${parseSource(source)}`;
	redirect(303, `/${params.forum}/join${query}`);
};
