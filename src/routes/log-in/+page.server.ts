import { fail } from '@sveltejs/kit';
import { PUBLIC_SITE_URL } from '$app/env/public';
import { requestMagicLink } from '#features/sign-in/server';
import { formText } from '#shared/forms/form-text.ts';
import { safeNextPath } from '#shared/url/safe-next.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ url }) => ({ next: url.searchParams.get('next') ?? '' });

export const actions = {
	default: async ({ request, locals }) => {
		const form = await request.formData();
		const email = formText(form, 'email');
		const next = safeNextPath(formText(form, 'next'));
		const result = await requestMagicLink(locals.db, email, PUBLIC_SITE_URL, next);
		if (result === 'sent') return { result };
		return fail(result === 'rate_limited' ? 429 : 400, { result, email });
	}
} satisfies Actions;
