import { error, fail, redirect } from '@sveltejs/kit';
import { createEvent, emptyFormValues, readEventForm } from '#features/edit-event/server';
import { requireOrganizerForum } from '#shared/admin/organizer.server.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ url }) => {
	// Recording a past meeting (?past) comes with its own save path later.
	if (url.searchParams.has('past')) error(404);
	return { values: emptyFormValues() };
};

export const actions = {
	default: async ({ request, locals, params }) => {
		const forum = await requireOrganizerForum(locals, params.forum);
		const read = await readEventForm(await request.formData(), {
			mode: 'event',
			now: new Date(),
			hasCover: false
		});
		if (!read.ok) return fail(400, { errors: read.errors, values: read.values });
		const result = await createEvent(locals.db, forum.id, read.input, read.cover);
		if (!result.ok) return fail(400, { errors: result.errors, values: read.values });
		redirect(303, `/admin/${forum.slug}/events/${result.id}`);
	}
} satisfies Actions;
