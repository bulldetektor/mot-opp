import { describe, expect, it } from 'vitest';
import { eventDbError } from './db-errors';

describe('eventDbError', () => {
	it('maps a unique violation to a form error', () => {
		expect(eventDbError({ code: '23505' })).toEqual({
			form: 'Nettadressen er allerede i bruk i dette forumet.'
		});
	});

	it('maps the trigger messages', () => {
		expect(eventDbError({ code: 'P0001', message: 'slug is locked' })).toEqual({
			form: 'Nettadressen kan ikke endres etter at møtet er publisert.'
		});
		expect(eventDbError({ message: 'unpublish not allowed' })).toEqual({
			form: 'Dette møtet kan ikke gjøres om til utkast.'
		});
		expect(eventDbError({ message: 'cancel not allowed' })).toEqual({
			form: 'Avlysning kommer senere.'
		});
		expect(eventDbError({ message: 'uncancel not allowed' })).toEqual({
			form: 'Avlyste møter kan ikke endres tilbake.'
		});
	});

	it('returns null for anything else', () => {
		expect(eventDbError({ code: '42501', message: 'permission denied' })).toBeNull();
		expect(eventDbError({})).toBeNull();
	});
});
