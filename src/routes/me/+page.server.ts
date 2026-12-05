import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

// Placeholder until the profile page (step 3, task B4): guarded, heading only.
export const load: PageServerLoad = ({ locals }) => {
	if (!locals.user) redirect(303, `/log-in?next=${encodeURIComponent('/me')}`);
};
