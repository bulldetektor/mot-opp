import { describe, expect, it } from 'vitest';
import { slugify } from './slugify';

describe('slugify', () => {
	it('turns punctuation into single hyphens', () => {
		expect(slugify('Sikkerhet i skyen – del 2!')).toBe('sikkerhet-i-skyen-del-2');
	});

	it('transliterates Norwegian letters', () => {
		expect(slugify('Årsmøte på Bærum')).toBe('arsmote-pa-baerum');
	});

	it('strips other diacritics', () => {
		expect(slugify('Café Zürich')).toBe('cafe-zurich');
	});

	it('cuts to 60 characters without a trailing hyphen', () => {
		const slug = slugify('ab '.repeat(34));
		expect(slug.length).toBeLessThanOrEqual(60);
		expect(slug.endsWith('-')).toBe(false);
	});

	it('returns an empty string when nothing is usable', () => {
		expect(slugify('!!!')).toBe('');
	});
});
