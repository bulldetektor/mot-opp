import { formText } from '#shared/forms/form-text.ts';
import type { Db } from '#shared/supabase/client.ts';
import type { SaveResult } from './types';

const MAX_LENGTH = 100;

/** Validates and saves the signed-in user's name and company. */
export async function saveProfile(db: Db, form: FormData): Promise<SaveResult> {
	const name = formText(form, 'name').trim();
	const company = formText(form, 'company').trim();

	const errors: { name?: string; company?: string } = {};
	if (!name) errors.name = 'Skriv inn navnet ditt.';
	else if (name.length > MAX_LENGTH) errors.name = `Navnet kan være maks ${MAX_LENGTH} tegn.`;
	if (company.length > MAX_LENGTH) errors.company = `Firma kan være maks ${MAX_LENGTH} tegn.`;
	if (errors.name || errors.company) return { ok: false, errors };

	const { data } = await db.auth.getClaims();
	const id = data?.claims.sub;
	if (!id) throw new Error('Not signed in');

	const { data: rows, error } = await db
		.from('profiles')
		.update({ name, company: company || null })
		.eq('id', id)
		.select('id');
	if (error) {
		console.error(`Could not save profile: ${error.code}`);
		throw new Error('Could not save profile');
	}
	// No row updated: the profile is missing (or RLS hides it). Nothing the visitor can
	// fix in the form, so fail loudly instead of saying «Lagret.».
	if (rows.length === 0) {
		console.error('Could not save profile: no row updated');
		throw new Error('Could not save profile');
	}
	return { ok: true };
}
