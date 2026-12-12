import { fail, redirect } from '@sveltejs/kit';
import { createEvent, emptyFormValues, readEventForm } from '#features/edit-event/server';
import { createHistoricalEvent } from '#features/record-historical-event/server';
import { requireOrganizerForum } from '#shared/admin/organizer.server.ts';
import type { Actions, PageServerLoad } from './$types';

// `?past` records a meeting that has already taken place (published at once).
export const load: PageServerLoad = async ({ url, parent }) => {
	// Awaited so the organizer guard in the layout always runs, also for __data.json.
	await parent();
	return { values: emptyFormValues(), past: url.searchParams.has('past') };
};

export const actions = {
	default: async ({ request, locals, params, url }) => {
		const forum = await requireOrganizerForum(locals, params.forum);
		const past = url.searchParams.has('past');
		const read = await readEventForm(await request.formData(), {
			mode: past ? 'past' : 'event',
			now: new Date(),
			hasCover: false
		});
		if (!read.ok) return fail(400, { errors: read.errors, values: read.values });
		const result = past
			? await createHistoricalEvent(locals.db, forum.id, read.input, read.cover)
			: await createEvent(locals.db, forum.id, read.input, read.cover);
		if (!result.ok) return fail(400, { errors: result.errors, values: read.values });
		redirect(303, `/admin/${forum.slug}/events/${result.id}`);
	}
} satisfies Actions;
