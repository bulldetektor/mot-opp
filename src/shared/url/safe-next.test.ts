import { describe, expect, it } from 'vitest';
import { safeNextPath } from './safe-next';

describe('safeNextPath', () => {
	it('keeps same-origin paths, including the query string', () => {
		expect(safeNextPath('/me')).toBe('/me');
		expect(safeNextPath('/ksuitf?source=qr')).toBe('/ksuitf?source=qr');
	});

	it.each([
		null,
		'',
		'//evil.example',
		'/\\evil',
		'https://evil.example',
		'javascript:alert(1)',
		'me',
		'/me\r\nX: y'
	])('falls back for %j', (raw) => {
		expect(safeNextPath(raw)).toBe('/me');
	});

	it('uses the given fallback', () => {
		expect(safeNextPath('//evil.example', '/')).toBe('/');
	});
});
