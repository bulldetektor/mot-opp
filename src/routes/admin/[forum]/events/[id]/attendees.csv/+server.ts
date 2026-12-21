import { error } from '@sveltejs/kit';
import { attendeesCsv, csvFileName } from '#features/list-attendees';
import { loadAttendees } from '#features/list-attendees/server';
import { requireOrganizerForum } from '#shared/admin/organizer.server.ts';
import type { RequestHandler } from './$types';

// Endpoints are not covered by the layout guard, so the organizer check is repeated here.
export const GET: RequestHandler = async ({ locals, params }) => {
	const forum = await requireOrganizerForum(locals, params.forum);
	const result = await loadAttendees(locals.db, forum.id, params.id);
	if (!result) error(404);
	return new Response(attendeesCsv(result.attendees), {
		headers: {
			'content-type': 'text/csv; charset=utf-8',
			'content-disposition': `attachment; filename="${csvFileName(forum.slug, result.event.slug)}"`,
			'cache-control': 'private, no-store'
		}
	});
};
