import { describe, expect, it } from 'vitest';
import { freeSlug } from './pick-slug.ts';

describe('freeSlug', () => {
	it('uses the slugified title when it is free', () => {
		expect(freeSlug('Julemøte', new Set())).toBe('julemote');
	});

	it('appends -2, -3 … when the address is taken', () => {
		expect(freeSlug('Julemøte', new Set(['julemote']))).toBe('julemote-2');
		expect(freeSlug('Julemøte', new Set(['julemote', 'julemote-2']))).toBe('julemote-3');
	});

	it('falls back to «mote» when the title has nothing usable', () => {
		expect(freeSlug('!!!', new Set())).toBe('mote');
	});

	it('never returns a reserved address', () => {
		expect(freeSlug('Admin', new Set())).toBe('admin-2');
		expect(freeSlug('Join', new Set())).toBe('join-2');
		expect(freeSlug('Calendar', new Set())).toBe('calendar-2');
	});

	it('keeps long titles within 60 characters, cutting the base before the suffix', () => {
		const title = 'ab '.repeat(40);
		const base = freeSlug(title, new Set());
		const slug = freeSlug(title, new Set([base]));
		expect(slug.length).toBeLessThanOrEqual(60);
		expect(slug.endsWith('-2')).toBe(true);
		expect(slug).not.toContain('--');
	});
});
