import { error, redirect } from '@sveltejs/kit';
import { resolve } from '$app/paths';
import { loadForum } from '#features/view-forum/server';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, params }) => {
	const slug = params.forum.toLowerCase();
	if (slug !== params.forum) {
		redirect(308, resolve('/[forum]', { forum: slug }));
	}

	const forum = await loadForum(locals.db, slug);
	if (!forum) {
		error(404);
	}

	return { forum };
};
