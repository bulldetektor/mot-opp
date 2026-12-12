import { describe, expect, it } from 'vitest';
import { COVER_BUCKET, coverImageUrl } from './cover-url';

describe('coverImageUrl', () => {
	it('builds the public storage URL and encodes each path segment', () => {
		expect(coverImageUrl('http://127.0.0.1:54321', 'f/e/a b.webp')).toBe(
			'http://127.0.0.1:54321/storage/v1/object/public/event-covers/f/e/a%20b.webp'
		);
	});

	it('exposes the bucket name', () => {
		expect(COVER_BUCKET).toBe('event-covers');
	});
});
