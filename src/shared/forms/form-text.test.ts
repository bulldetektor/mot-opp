import { describe, expect, it } from 'vitest';
import { formText } from './form-text';

describe('formText', () => {
	const form = new FormData();
	form.set('email', 'ola@example.no');
	form.set('file', new Blob(['x']), 'x.txt');

	it('returns a text field', () => {
		expect(formText(form, 'email')).toBe('ola@example.no');
	});

	it('returns an empty string for a missing field or a file', () => {
		expect(formText(form, 'missing')).toBe('');
		expect(formText(form, 'file')).toBe('');
	});
});
