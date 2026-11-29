import { describe, expect, it } from 'vitest';
import { lowercaseRedirectTarget } from './lowercase-redirect';

const target = (path: string) => lowercaseRedirectTarget(new URL(path, 'http://localhost'));

describe('lowercaseRedirectTarget', () => {
	it('lowercases the path and keeps the query string', () => {
		expect(target('/KSUITF?kilde=qr')).toBe('/ksuitf?kilde=qr');
	});

	it('returns null when the path is already lowercase', () => {
		expect(target('/ksuitf?kilde=QR')).toBeNull();
	});

	it('leaves framework assets alone', () => {
		expect(target('/_app/immutable/Entry.js')).toBeNull();
	});

	it('never produces a protocol-relative or backslash URL (open redirect)', () => {
		const url = new URL('http://localhost/');
		url.pathname = '//Evil.example/x';
		expect(lowercaseRedirectTarget(url)).toBe('/evil.example/x');

		const backslash = new URL('http://localhost/');
		backslash.pathname = '/\\Evil.example';
		const result = lowercaseRedirectTarget(backslash);
		expect(result?.startsWith('//')).not.toBe(true);
		expect(result?.startsWith('/\\')).not.toBe(true);
	});
});
