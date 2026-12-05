import { describe, expect, it } from 'vitest';
import { parseSource } from './source';

describe('parseSource', () => {
	it('keeps a valid source, lowercased', () => {
		expect(parseSource('qr')).toBe('qr');
		expect(parseSource('QR')).toBe('qr');
		expect(parseSource('cross-forum')).toBe('cross-forum');
	});

	it.each([null, '', 'a b', '<b>', 'x'.repeat(33)])('falls back to signup for %j', (raw) => {
		expect(parseSource(raw)).toBe('signup');
	});

	it('accepts exactly 32 characters', () => {
		expect(parseSource('x'.repeat(32))).toBe('x'.repeat(32));
	});
});
