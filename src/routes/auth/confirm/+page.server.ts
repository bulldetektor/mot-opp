import { fail, redirect } from '@sveltejs/kit';
import { followForum } from '#features/follow-forum/server';
import { parseJoinConfirmPath } from '#features/join-forum';
import { loadJoinTarget } from '#features/join-forum/server';
import { confirmMagicLink } from '#features/sign-in/server';
import { formText } from '#shared/forms/form-text.ts';
import { safeNextPath } from '#shared/url/safe-next.ts';
import type { Actions, PageServerLoad } from './$types';

/** The Postgres/PostgREST code of a failed call, never its message (it can hold personal data). */
const errorCode = (e: unknown) =>
	(e instanceof Error && (e.cause as { code?: string } | undefined)?.code) || 'unknown';

// Opening the link only shows a button: mail scanners that follow links must not sign in.
export const load: PageServerLoad = async ({ url, locals }) => {
	const next = url.searchParams.get('next') ?? '';
	const join = parseJoinConfirmPath(next);
	// A join link names the forum, so the button says what it does. Inactive forum: plain sign-in.
	const target = join
		? await loadJoinTarget(locals.db, join.slug).catch((e: unknown) => {
				console.error(`Could not load join forum: ${errorCode(e)}`);
				return null;
			})
		: null;
	return {
		tokenHash: url.searchParams.get('token_hash') ?? '',
		next,
		...(target && {
			join: true,
			heading: `Bekreft medlemskap i ${target.name}`,
			body: `Når du trykker Bekreft, blir du med i ${target.name} og får e-post om møter der.`,
			buttonLabel: 'Bekreft'
		})
	};
};

export const actions = {
	default: async ({ request, locals }) => {
		const form = await request.formData();
		const result = await confirmMagicLink(locals.db, formText(form, 'token_hash'));
		if (result === 'invalid') return fail(400, { invalid: true });
		// The link is still good: show the button again (same token and next).
		if (result === 'rate_limited') return fail(429, { rateLimited: true });
		const next = formText(form, 'next');
		const join = parseJoinConfirmPath(next);
		if (join) {
			// Follow only when the page promised a membership (it found the forum): the `join`
			// field. Otherwise this was a plain sign-in, and the join path is no place to land.
			if (formText(form, 'join') !== '1') redirect(303, '/me');
			// The press that signs in also subscribes. Signed in already: a failure here
			// only means they follow from /me instead.
			const followed = await followForum(locals.db, join.slug, join.source).catch((e: unknown) => {
				console.error(`Could not follow forum after sign-in: ${errorCode(e)}`);
				return false;
			});
			redirect(303, followed ? `/${join.slug}/join/confirmed` : '/me');
		}
		redirect(303, safeNextPath(next));
	}
} satisfies Actions;
