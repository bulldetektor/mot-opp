import { error, fail, redirect } from '@sveltejs/kit';
import { SUPABASE_URL } from '$app/env/private';
import { isFollowing } from '#features/follow-forum/server';
import { loadRsvpPanel, submitRsvp, withdrawRsvp } from '#features/rsvp/server';
import { rsvpWindow } from '#features/rsvp';
import { loadEvent } from '#features/view-event/server';
import { formText } from '#shared/forms/form-text.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, params }) => {
	const now = new Date();
	const event = await loadEvent(locals.db, params.forum, params.event, SUPABASE_URL, now);
	if (!event) {
		error(404);
	}
	const window = rsvpWindow(event, now);
	const userId = locals.user?.id ?? null;
	// Names and the user's own sign-up are personal: never cache a signed-in response.
	if (userId) locals.setHeadersOnce({ 'cache-control': 'private, no-store' });
	const [rsvp, following] = await Promise.all([
		loadRsvpPanel(locals.db, userId, event.id, window.namesVisible),
		userId ? isFollowing(locals.db, userId, event.forumSlug) : Promise.resolve(false)
	]);
	return { event, window, rsvp, following };
};

type RsvpAction = typeof submitRsvp;

function rsvpAction(run: RsvpAction): Actions[string] {
	return async ({ request, locals, url }) => {
		if (!locals.user) redirect(303, `/log-in?next=${encodeURIComponent(url.pathname)}`);
		const form = await request.formData();
		const result = await run(locals.db, form);
		if (result.ok) redirect(303, url.pathname);
		if (result.notFound) error(404);
		return fail(400, { message: result.message, name: formText(form, 'name') });
	};
}

export const actions = {
	rsvp: rsvpAction(submitRsvp),
	withdraw: rsvpAction(withdrawRsvp)
} satisfies Actions;
