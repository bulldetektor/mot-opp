import { fail, redirect } from '@sveltejs/kit';
import { confirmMagicLink } from '#features/sign-in/server';
import { formText } from '#shared/forms/form-text.ts';
import { safeNextPath } from '#shared/url/safe-next.ts';
import type { Actions, PageServerLoad } from './$types';

// Opening the link only shows a button: mail scanners that follow links must not sign in.
export const load: PageServerLoad = ({ url }) => ({
	tokenHash: url.searchParams.get('token_hash') ?? '',
	next: url.searchParams.get('next') ?? ''
});

export const actions = {
	default: async ({ request, locals }) => {
		const form = await request.formData();
		const result = await confirmMagicLink(locals.db, formText(form, 'token_hash'));
		if (result === 'invalid') return fail(400, { invalid: true });
		// The link is still good: show the button again (same token and next).
		if (result === 'rate_limited') return fail(429, { rateLimited: true });
		redirect(303, safeNextPath(formText(form, 'next')));
	}
} satisfies Actions;
