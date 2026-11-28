import { describe, expect, it } from 'vitest';
import { parseSiteUrl } from './config';

describe('parseSiteUrl', () => {
	it('returns the origin without a trailing slash', () => {
		expect(parseSiteUrl('https://motopp.no/')).toBe('https://motopp.no');
		expect(parseSiteUrl('https://staging.motopp.no')).toBe('https://staging.motopp.no');
		expect(parseSiteUrl('http://localhost:5173')).toBe('http://localhost:5173');
	});

	it('rejects a missing or empty value', () => {
		expect(() => parseSiteUrl(undefined)).toThrow(/PUBLIC_SITE_URL/);
		expect(() => parseSiteUrl('')).toThrow(/PUBLIC_SITE_URL/);
	});

	it('rejects values that are not http(s) URLs', () => {
		expect(() => parseSiteUrl('motopp.no')).toThrow(/PUBLIC_SITE_URL/);
		expect(() => parseSiteUrl('ftp://motopp.no')).toThrow(/PUBLIC_SITE_URL/);
	});
});
