import { describe, expect, it } from 'vitest';
import { parseOrigin, parseRequired, parseSiteUrl } from './config';

describe('parseOrigin', () => {
	it('returns the origin of a local Supabase URL', () => {
		expect(parseOrigin('SUPABASE_URL', 'http://127.0.0.1:55321')).toBe('http://127.0.0.1:55321');
	});

	it('names the variable when the value is missing or invalid', () => {
		expect(() => parseOrigin('SUPABASE_URL', undefined)).toThrow(/SUPABASE_URL/);
		expect(() => parseOrigin('SUPABASE_URL', 'not a url')).toThrow(/SUPABASE_URL/);
	});
});

describe('parseRequired', () => {
	it('returns a non-empty value', () => {
		expect(parseRequired('SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_x')).toBe('sb_publishable_x');
	});

	it('names the variable when the value is missing or blank', () => {
		expect(() => parseRequired('SUPABASE_PUBLISHABLE_KEY', undefined)).toThrow(
			/SUPABASE_PUBLISHABLE_KEY/
		);
		expect(() => parseRequired('SUPABASE_PUBLISHABLE_KEY', '  ')).toThrow(
			/SUPABASE_PUBLISHABLE_KEY/
		);
	});
});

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
