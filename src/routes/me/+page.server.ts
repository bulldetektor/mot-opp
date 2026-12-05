import { fail, redirect } from '@sveltejs/kit';
import { loadProfile, saveProfile } from '#features/edit-profile/server';
import { formText } from '#shared/forms/form-text.ts';
import type { Actions, PageServerLoad } from './$types';

const signInRedirect = `/log-in?next=${encodeURIComponent('/me')}`;

export const load: PageServerLoad = async ({ locals }) => {
	if (!locals.user) redirect(303, signInRedirect);
	// Personal data: never cache, so back/forward after «Logg ut» on a shared computer
	// cannot show it. Once-guarded: a session refresh may have sent no-store already.
	locals.setHeadersOnce({ 'cache-control': 'private, no-store' });
	return { profile: await loadProfile(locals.db, locals.user.id) };
};

export const actions = {
	default: async ({ request, locals }) => {
		if (!locals.user) redirect(303, signInRedirect);
		const form = await request.formData();
		const result = await saveProfile(locals.db, form);
		if (result.ok) return { saved: true };
		return fail(400, {
			errors: result.errors,
			name: formText(form, 'name'),
			company: formText(form, 'company')
		});
	}
} satisfies Actions;
