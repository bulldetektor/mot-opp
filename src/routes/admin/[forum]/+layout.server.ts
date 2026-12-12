import { requireOrganizerForum } from '#shared/admin/organizer.server.ts';
import type { LayoutServerLoad } from './$types';

// Only organizers (and owners) of this forum get past here; everyone else gets 404, so
// the admin area does not reveal itself. Layouts do not guard actions: every action
// calls requireOrganizerForum again.
export const load: LayoutServerLoad = async ({ locals, params }) => {
	const forum = await requireOrganizerForum(locals, params.forum);
	// Drafts and admin pages are personal: never cached.
	locals.setHeadersOnce({ 'cache-control': 'private, no-store' });
	return { forum };
};
