import type { Db } from '#shared/supabase/client.ts';
import type { Profile } from './types';

/**
 * The signed-in user's own profile. Filters on `userId` explicitly rather than relying
 * on row-level security alone, so it stays one row if organizers may later read more.
 */
export async function loadProfile(db: Db, userId: string): Promise<Profile> {
	const { data, error } = await db
		.from('profiles')
		.select('email, name, company')
		.eq('id', userId)
		.single();
	if (error) {
		// Code only: error messages can contain the address.
		console.error(`Could not load profile: ${error.code}`);
		throw new Error('Could not load profile');
	}
	return data;
}
