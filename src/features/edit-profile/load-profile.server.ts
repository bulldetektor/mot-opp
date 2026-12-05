import type { Db } from '#shared/supabase/client.ts';
import type { Profile } from './types';

/** The signed-in user's own profile (row-level security limits the query to it). */
export async function loadProfile(db: Db): Promise<Profile> {
	const { data, error } = await db.from('profiles').select('email, name, company').single();
	if (error) {
		// Code only: error messages can contain the address.
		console.error(`Could not load profile: ${error.code}`);
		throw new Error('Could not load profile');
	}
	return data;
}
