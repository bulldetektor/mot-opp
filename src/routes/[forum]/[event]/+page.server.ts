import { error } from '@sveltejs/kit';
import { loadEvent } from '#features/view-event/server';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, params }) => {
	const event = await loadEvent(locals.db, params.forum, params.event);
	if (!event) {
		error(404);
	}
	return { event };
};
