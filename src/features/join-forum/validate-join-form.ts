import { formText } from '#shared/forms/form-text.ts';
import type { JoinFormErrors } from './types';

const MAX_NAME_LENGTH = 100;

/**
 * Checks the join form. The e-mail's shape is checked later by `requestMagicLink`; here it
 * only has to be filled in.
 */
export function validateJoinForm(
	form: FormData
): { ok: true; email: string; name: string } | { ok: false; errors: JoinFormErrors } {
	const email = formText(form, 'email').trim();
	const name = formText(form, 'name').trim();
	const errors: JoinFormErrors = {};

	if (!email) errors.email = 'Skriv e-postadressen din.';
	if (!name) errors.name = 'Skriv navnet ditt.';
	else if (name.length > MAX_NAME_LENGTH) errors.name = 'Navnet kan ha høyst 100 tegn.';
	if (formText(form, 'consent') !== 'yes') errors.consent = 'Du må samtykke for å bli med.';

	return Object.keys(errors).length > 0 ? { ok: false, errors } : { ok: true, email, name };
}
