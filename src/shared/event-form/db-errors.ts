import type { EventFormErrors } from './types';

/** Maps a database error from saving a meeting to a form error; null means unexpected (caller throws). */
export function eventDbError(error: { code?: string; message?: string }): EventFormErrors | null {
	if (error.code === '23505') return { form: 'Nettadressen er allerede i bruk i dette forumet.' };
	switch (error.message) {
		case 'slug is locked':
			return { form: 'Nettadressen kan ikke endres etter at møtet er publisert.' };
		case 'unpublish not allowed':
			return { form: 'Dette møtet kan ikke gjøres om til utkast.' };
		case 'cancel not allowed':
			return { form: 'Avlysning kommer senere.' };
		case 'uncancel not allowed':
			return { form: 'Avlyste møter kan ikke endres tilbake.' };
		default:
			return null;
	}
}
