import { error } from '@sveltejs/kit';
import { SUPABASE_URL } from '$app/env/private';
import { PUBLIC_SITE_URL } from '$app/env/public';
import { eventIcs, loadEvent } from '#features/view-event/server';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ locals, params }) => {
	const event = await loadEvent(locals.db, params.forum, params.event, SUPABASE_URL, new Date());
	if (!event) {
		error(404);
	}
	return new Response(eventIcs(event, PUBLIC_SITE_URL, new Date()), {
		headers: {
			'Content-Type': 'text/calendar; charset=utf-8',
			'Content-Disposition': `attachment; filename="${event.slug}.ics"`
		}
	});
};
