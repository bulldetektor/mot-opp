import { describe, expect, it } from 'vitest';
import { lowercaseRedirectTarget } from './lowercase-redirect';

const target = (path: string) => lowercaseRedirectTarget(new URL(path, 'http://localhost'));

describe('lowercaseRedirectTarget', () => {
	it('lowercases the path and keeps the query string', () => {
		expect(target('/KSUITF?source=qr')).toBe('/ksuitf?source=qr');
	});

	it('returns null when the path is already lowercase', () => {
		expect(target('/ksuitf?source=QR')).toBeNull();
	});

	it('leaves framework assets alone', () => {
		expect(target('/_app/immutable/Entry.js')).toBeNull();
	});

	it('leaves percent-escapes alone so æ/ø/å paths do not redirect forever', () => {
		// Workers normalise escapes to uppercase; lowercasing them would redirect again.
		expect(target('/ksuitf/julem%C3%B8te')).toBeNull();
		expect(target('/KSUITF/julem%C3%B8te')).toBe('/ksuitf/julem%C3%B8te');
	});

	it('is idempotent: its own target never redirects again', () => {
		for (const path of ['/KSUITF?source=qr', '/Ksuitf/M%c3%b8te', '/A%2fB']) {
			const first = target(path);
			expect(first).not.toBeNull();
			const runtimeUrl = new URL(first!, 'http://localhost');
			runtimeUrl.pathname = runtimeUrl.pathname.replace(/%[0-9a-f]{2}/gi, (m) => m.toUpperCase());
			expect(lowercaseRedirectTarget(runtimeUrl)).toBeNull();
		}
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
