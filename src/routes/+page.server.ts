import { loadPortal } from '#features/portal/server';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals }) => loadPortal(locals.db);
