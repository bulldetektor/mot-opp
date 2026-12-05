import { describe, expect, it } from 'vitest';
import { validateJoinForm } from './validate-join-form';

function form(fields: Record<string, string>) {
	const data = new FormData();
	for (const [key, value] of Object.entries(fields)) data.set(key, value);
	return data;
}
const valid = { email: 'ola@example.no', name: 'Ola Nordmann', consent: 'yes' };

describe('validateJoinForm', () => {
	it('returns trimmed values when valid', () => {
		expect(
			validateJoinForm(form({ ...valid, name: '  Ola Nordmann ', email: ' ola@example.no ' }))
		).toEqual({ ok: true, email: 'ola@example.no', name: 'Ola Nordmann' });
	});

	it('requires a name', () => {
		expect(validateJoinForm(form({ ...valid, name: '   ' }))).toEqual({
			ok: false,
			errors: { name: 'Skriv navnet ditt.' }
		});
	});

	it('limits the name to 100 characters', () => {
		expect(validateJoinForm(form({ ...valid, name: 'x'.repeat(101) }))).toEqual({
			ok: false,
			errors: { name: 'Navnet kan ha høyst 100 tegn.' }
		});
		expect(validateJoinForm(form({ ...valid, name: 'x'.repeat(100) })).ok).toBe(true);
	});

	it('requires consent', () => {
		const result = validateJoinForm(form({ email: valid.email, name: valid.name }));
		expect(result).toEqual({ ok: false, errors: { consent: 'Du må samtykke for å bli med.' } });
	});

	it('requires an e-mail address', () => {
		expect(validateJoinForm(form({ ...valid, email: ' ' }))).toEqual({
			ok: false,
			errors: { email: 'Skriv e-postadressen din.' }
		});
	});

	it('reports every problem at once', () => {
		const result = validateJoinForm(form({}));
		expect(result.ok).toBe(false);
		if (!result.ok) expect(Object.keys(result.errors).sort()).toEqual(['consent', 'email', 'name']);
	});
});
