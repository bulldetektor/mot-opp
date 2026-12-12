import { error, fail, redirect, type ActionFailure } from '@sveltejs/kit';
import { PUBLIC_SITE_URL } from '$app/env/public';
import { SUPABASE_URL } from '$app/env/private';
import {
	deleteEvent,
	formValuesOf,
	loadAdminEvent,
	readEventForm,
	updateEvent
} from '#features/edit-event/server';
import type { AdminEvent } from '#features/edit-event';
import { publishEvent, unpublishEvent } from '#features/publish-event/server';
import { requireOrganizerForum } from '#shared/admin/organizer.server.ts';
import type { EventFormErrors, EventFormValues } from '#shared/event-form/types.ts';
import { coverImageUrl } from '#shared/storage/cover-url.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, params, parent }) => {
	const { forum } = await parent();
	const event = await loadAdminEvent(locals.db, forum.id, params.id);
	if (!event) error(404);
	return {
		event,
		siteUrl: PUBLIC_SITE_URL,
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

/** Reads and saves the posted form; the failure is the response to return as is. */
async function saveForm(
	request: Request,
	locals: App.Locals,
	forumId: string,
	event: AdminEvent
): Promise<
	| { failure: ActionFailure<{ errors: EventFormErrors; values: EventFormValues }> }
	| { values: EventFormValues }
> {
	const read = await readEventForm(await request.formData(), {
		mode: event.isHistorical ? 'past' : 'event',
		now: new Date(),
		hasCover: event.coverPath !== null
	});
	if (!read.ok) return { failure: fail(400, { errors: read.errors, values: read.values }) };
	const result = await updateEvent(locals.db, forumId, event, read.input, read.cover);
	if (!result.ok) return { failure: fail(400, { errors: result.errors, values: read.values }) };
	return { values: read.values };
}

export const actions = {
	save: async ({ request, locals, params }) => {
		const { forum, event } = await guard(locals, params);
		const saved = await saveForm(request, locals, forum.id, event);
		return 'failure' in saved ? saved.failure : { saved: true };
	},

	// The posted form is saved first; if that fails nothing is published.
	publish: async ({ request, locals, params }) => {
		const { forum, event } = await guard(locals, params);
		const saved = await saveForm(request, locals, forum.id, event);
		if ('failure' in saved) return saved.failure;
		const result = await publishEvent(locals.db, event.id);
		if (!result.ok) return fail(400, { errors: result.errors, values: saved.values });
		return { published: true };
	},

	// Like publish: the posted form is saved first; if that fails it stays published.
	unpublish: async ({ request, locals, params }) => {
		const { forum, event } = await guard(locals, params);
		const saved = await saveForm(request, locals, forum.id, event);
		if ('failure' in saved) return saved.failure;
		const result = await unpublishEvent(locals.db, event.id);
		if (!result.ok) return fail(400, { errors: result.errors, values: saved.values });
		return { unpublished: true };
	},

	delete: async ({ locals, params }) => {
		const { forum, event } = await guard(locals, params);
		if (!(await deleteEvent(locals.db, forum.id, event))) {
			return fail(400, {
				errors: { form: 'Møtet kan ikke slettes fordi det har vært publisert.' },
				values: formValuesOf(event)
			});
		}
		redirect(303, `/admin/${forum.slug}`);
	}
} satisfies Actions;
