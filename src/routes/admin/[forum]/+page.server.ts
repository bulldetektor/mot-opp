import { listAdminEvents } from '#features/edit-event/server';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, parent }) => {
	const { forum } = await parent();
	return listAdminEvents(locals.db, forum.id, new Date());
};
