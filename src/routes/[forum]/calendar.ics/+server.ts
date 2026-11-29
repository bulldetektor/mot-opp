import { error } from '@sveltejs/kit';
import { PUBLIC_SITE_URL } from '$app/env/public';
import { loadCalendarFeed } from '#features/calendar-feed/server';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ locals, params }) => {
	const ics = await loadCalendarFeed(locals.db, params.forum, PUBLIC_SITE_URL);
	if (ics === null) {
		error(404);
	}
	return new Response(ics, {
		headers: {
			'Content-Type': 'text/calendar; charset=utf-8',
			'Cache-Control': 'public, max-age=900'
		}
	});
};
