import { error, fail, redirect } from '@sveltejs/kit';
import { SUPABASE_URL } from '$app/env/private';
import {
	deleteEvent,
	formValuesOf,
	loadAdminEvent,
	readEventForm,
	updateEvent
} from '#features/edit-event/server';
import { requireOrganizerForum } from '#shared/admin/organizer.server.ts';
import { coverImageUrl } from '#shared/storage/cover-url.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, params, parent }) => {
	const { forum } = await parent();
	const event = await loadAdminEvent(locals.db, forum.id, params.id);
	if (!event) error(404);
	return {
		event,
		values: formValuesOf(event),
		coverUrl: event.coverPath ? coverImageUrl(SUPABASE_URL, event.coverPath) : null
	};
};

/** The same guard as the layout, plus the meeting itself (404 when not in this forum). */
async function guard(locals: App.Locals, params: { forum: string; id: string }) {
	const forum = await requireOrganizerForum(locals, params.forum);
	const event = await loadAdminEvent(locals.db, forum.id, params.id);
	if (!event) error(404);
	return { forum, event };
}

export const actions = {
	save: async ({ request, locals, params }) => {
		const { forum, event } = await guard(locals, params);
		const read = await readEventForm(await request.formData(), {
			mode: event.isHistorical ? 'past' : 'event',
			now: new Date(),
			hasCover: event.coverPath !== null
		});
		if (!read.ok) return fail(400, { errors: read.errors, values: read.values });
		const result = await updateEvent(locals.db, forum.id, event, read.input, read.cover);
		if (!result.ok) return fail(400, { errors: result.errors, values: read.values });
		return { saved: true };
	},

	delete: async ({ locals, params }) => {
		const { forum, event } = await guard(locals, params);
		if (!(await deleteEvent(locals.db, event))) {
			return fail(400, {
				errors: { form: 'Møtet kan ikke slettes fordi det har vært publisert.' },
				values: formValuesOf(event)
			});
		}
		redirect(303, `/admin/${forum.slug}`);
	}
} satisfies Actions;
