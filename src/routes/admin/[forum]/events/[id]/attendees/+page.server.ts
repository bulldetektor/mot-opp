import { error } from '@sveltejs/kit';
import { loadAttendees } from '#features/list-attendees/server';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, params, parent }) => {
	const { forum } = await parent();
	const result = await loadAttendees(locals.db, forum.id, params.id);
	if (!result) error(404);
	return result;
};
