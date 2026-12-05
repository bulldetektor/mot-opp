import { describe, expect, it } from 'vitest';
import { backPath } from './back-path';

const origin = 'https://mot.test';

describe('backPath', () => {
	it('returns to the forum page or join page it came from', () => {
		expect(backPath(`${origin}/testforum`, origin, 'testforum')).toBe('/testforum');
		expect(backPath(`${origin}/testforum/join`, origin, 'testforum')).toBe('/testforum/join');
	});

	it('keeps no query string, so a source cannot be smuggled back', () => {
		expect(backPath(`${origin}/testforum/join?source=x`, origin, 'testforum')).toBe(
			'/testforum/join'
		);
	});

	it('falls back to the forum page for other paths, origins, or garbage', () => {
		expect(backPath(null, origin, 'testforum')).toBe('/testforum');
		expect(backPath('', origin, 'testforum')).toBe('/testforum');
		expect(backPath('not a url', origin, 'testforum')).toBe('/testforum');
		expect(backPath(`${origin}/other`, origin, 'testforum')).toBe('/testforum');
		expect(backPath(`${origin}/testforum/join/confirmed`, origin, 'testforum')).toBe('/testforum');
		expect(backPath('https://evil.test/testforum/join', origin, 'testforum')).toBe('/testforum');
	});
});
