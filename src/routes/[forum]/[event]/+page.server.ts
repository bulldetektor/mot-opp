import { error } from '@sveltejs/kit';
import { SUPABASE_URL } from '$app/env/private';
import { loadEvent } from '#features/view-event/server';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, params }) => {
	const event = await loadEvent(locals.db, params.forum, params.event, SUPABASE_URL, new Date());
	if (!event) {
		error(404);
	}
	return { event };
};
