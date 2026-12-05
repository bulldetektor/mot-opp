import { error, fail, redirect } from '@sveltejs/kit';
import { PUBLIC_SITE_URL, PUBLIC_TURNSTILE_SITE_KEY } from '$app/env/public';
import { TURNSTILE_SECRET_KEY } from '$app/env/private';
import { backPath, followForum, isFollowing, unfollowForum } from '#features/follow-forum/server';
import { joinConfirmPath, parseSource } from '#features/join-forum';
import { loadJoinTarget, validateJoinForm } from '#features/join-forum/server';
import { requestMagicLink } from '#features/sign-in/server';
import { formText } from '#shared/forms/form-text.ts';
import { verifyTurnstile } from '#shared/turnstile/verify.ts';
import type { Actions, PageServerLoad } from './$types';

const signInPath = (slug: string) => `/log-in?next=${encodeURIComponent(`/${slug}`)}`;

export const load: PageServerLoad = async ({ locals, params, url }) => {
	const forum = await loadJoinTarget(locals.db, params.forum);
	if (!forum) error(404);
	return {
		forum,
		source: parseSource(url.searchParams.get('source')),
		siteKey: PUBLIC_TURNSTILE_SITE_KEY,
		signedIn: locals.user !== null,
		following: locals.user ? await isFollowing(locals.db, locals.user.id, forum.slug) : false
	};
};

export const actions = {
	join: async ({ request, locals, params, getClientAddress }) => {
		const forum = await loadJoinTarget(locals.db, params.forum);
		if (!forum) error(404);

		const form = await request.formData();
		const human = await verifyTurnstile(
			formText(form, 'cf-turnstile-response'),
			TURNSTILE_SECRET_KEY,
			getClientAddress()
		);
		const values = { email: formText(form, 'email'), name: formText(form, 'name') };
		if (!human) return fail(400, { result: 'bot_check_failed' as const, ...values });

		const checked = validateJoinForm(form);
		if (!checked.ok) return fail(400, { errors: checked.errors, ...values });

		const source = parseSource(formText(form, 'source'));
		const result = await requestMagicLink(
			locals.db,
			checked.email,
			PUBLIC_SITE_URL,
			joinConfirmPath(forum.slug, source),
			{ name: checked.name }
		);
		if (result === 'sent') return { result };
		return fail(result === 'rate_limited' ? 429 : 400, { result, ...values });
	},

	follow: async ({ request, locals, params, url }) => {
		const forum = await loadJoinTarget(locals.db, params.forum);
		if (!forum) error(404);
		if (!locals.user) redirect(303, signInPath(forum.slug));
		const form = await request.formData();
		await followForum(locals.db, forum.slug, parseSource(formText(form, 'source')));
		redirect(303, backPath(request.headers.get('referer'), url.origin, forum.slug));
	},

	unfollow: async ({ request, locals, params, url }) => {
		const forum = await loadJoinTarget(locals.db, params.forum);
		if (!forum) error(404);
		if (!locals.user) redirect(303, signInPath(forum.slug));
		await unfollowForum(locals.db, forum.slug);
		redirect(303, backPath(request.headers.get('referer'), url.origin, forum.slug));
	}
} satisfies Actions;
