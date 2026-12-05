import { error, redirect } from '@sveltejs/kit';
import { loadProfile } from '#features/edit-profile/server';
import { isForumSlug } from '#features/join-forum';
import { followForum, listForumsWithFollowing } from '#features/follow-forum/server';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, params }) => {
	// The param is decoded (%5C becomes a backslash): never build a redirect from it unchecked.
	if (!isForumSlug(params.forum)) error(404);
	const forumPath = `/${params.forum}`;
	if (!locals.user) {
		redirect(303, `/log-in?next=${encodeURIComponent(`${forumPath}/join/confirmed`)}`);
	}
	locals.setHeadersOnce({ 'cache-control': 'private, no-store' });

	const forums = await listForumsWithFollowing(locals.db, locals.user.id);
	const forum = forums.find((f) => f.slug === params.forum);
	if (!forum?.following) redirect(303, forumPath);

	const profile = await loadProfile(locals.db, locals.user.id);
	return {
		forum: { slug: forum.slug, name: forum.name },
		name: profile.name,
		others: forums.filter((f) => f.slug !== forum.slug && !f.following)
	};
};

export const actions = {
	followOthers: async ({ request, locals }) => {
		if (!locals.user) error(401);
		const form = await request.formData();
		const slugs = new Set(form.getAll('slug').filter((v) => typeof v === 'string'));
		const forums = await listForumsWithFollowing(locals.db, locals.user.id);
		const names = new Map(forums.map((f) => [f.slug, f.name]));
		const followed: string[] = [];
		for (const slug of slugs) {
			// Unknown or inactive slugs: follow returns false and they are skipped.
			const name = names.get(slug);
			if (name && (await followForum(locals.db, slug, 'cross-forum'))) followed.push(name);
		}
		return { followed };
	}
} satisfies Actions;
