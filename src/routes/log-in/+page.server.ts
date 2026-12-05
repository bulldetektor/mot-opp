import { fail } from '@sveltejs/kit';
import { PUBLIC_SITE_URL, PUBLIC_TURNSTILE_SITE_KEY } from '$app/env/public';
import { TURNSTILE_SECRET_KEY } from '$app/env/private';
import { requestMagicLink } from '#features/sign-in/server';
import { formText } from '#shared/forms/form-text.ts';
import { verifyTurnstile } from '#shared/turnstile/verify.ts';
import { safeNextPath } from '#shared/url/safe-next.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ url }) => ({
	next: url.searchParams.get('next') ?? '',
	siteKey: PUBLIC_TURNSTILE_SITE_KEY
});

export const actions = {
	default: async ({ request, locals, getClientAddress }) => {
		const form = await request.formData();
		const email = formText(form, 'email');
		const human = await verifyTurnstile(
			formText(form, 'cf-turnstile-response'),
			TURNSTILE_SECRET_KEY,
			getClientAddress()
		);
		if (!human) return fail(400, { result: 'bot_check_failed' as const, email });
		const next = safeNextPath(formText(form, 'next'));
		const result = await requestMagicLink(locals.db, email, PUBLIC_SITE_URL, next);
		if (result === 'sent') return { result };
		return fail(result === 'rate_limited' ? 429 : 400, { result, email });
	}
} satisfies Actions;
