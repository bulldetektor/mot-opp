import { redirect } from '@sveltejs/kit';
import { signOut } from '#features/sign-in/server';
import type { RequestHandler } from './$types';

// POST only (the header's «Logg ut» form): a GET must never sign anyone out.
export const POST: RequestHandler = async ({ locals }) => {
	await signOut(locals.db);
	redirect(303, '/');
};
