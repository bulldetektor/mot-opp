import { fail, redirect } from '@sveltejs/kit';
import { followForum, listForumsWithFollowing, unfollowForum } from '#features/follow-forum/server';
import { listMyRsvps } from '#features/my-rsvps/server';
import { loadProfile, saveProfile } from '#features/edit-profile/server';
import { formText } from '#shared/forms/form-text.ts';
import type { Actions, PageServerLoad } from './$types';

const signInRedirect = `/log-in?next=${encodeURIComponent('/me')}`;

export const load: PageServerLoad = async ({ locals }) => {
	if (!locals.user) redirect(303, signInRedirect);
	// Personal data: never cache, so back/forward after «Logg ut» on a shared computer
	// cannot show it. Once-guarded: a session refresh may have sent no-store already.
	locals.setHeadersOnce({ 'cache-control': 'private, no-store' });
	const [profile, forums, myRsvps] = await Promise.all([
		loadProfile(locals.db, locals.user.id),
		listForumsWithFollowing(locals.db, locals.user.id),
		listMyRsvps(locals.db, locals.user.id, new Date())
	]);
	return { profile, forums, myRsvps };
};

export const actions = {
	save: async ({ request, locals }) => {
		if (!locals.user) redirect(303, signInRedirect);
		const form = await request.formData();
		const result = await saveProfile(locals.db, form);
		if (result.ok) return { saved: true };
		return fail(400, {
			errors: result.errors,
			name: formText(form, 'name'),
			company: formText(form, 'company')
		});
	},

	follow: async ({ request, locals }) => {
		if (!locals.user) redirect(303, signInRedirect);
		const slug = formText(await request.formData(), 'slug');
		// Unknown or inactive slugs: follow returns false and nothing changes.
		await followForum(locals.db, slug, 'me');
		redirect(303, '/me');
	},

	unfollow: async ({ request, locals }) => {
		if (!locals.user) redirect(303, signInRedirect);
		await unfollowForum(locals.db, formText(await request.formData(), 'slug'));
		redirect(303, '/me');
	}
} satisfies Actions;
