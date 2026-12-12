import { describe, expect, it } from 'vitest';
import { readEventForm } from './read-event-form.server';

const now = new Date('2026-12-12T12:00:00Z');
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0];

function form(extra: Record<string, string | File> = {}) {
	const data = new FormData();
	const fields: Record<string, string | File> = {
		title: 'Julemøte',
		slug: 'julemote',
		starts_at: '2027-01-14T18:00',
		ends_at: '2027-01-14T20:00',
		description: '',
		...extra
	};
	for (const [key, value] of Object.entries(fields)) data.set(key, value);
	return data;
}

describe('readEventForm', () => {
	it('returns the input and the typed values', async () => {
		const result = await readEventForm(form(), { mode: 'event', now, hasCover: false });
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(result.input.slug).toBe('julemote');
		expect(result.cover).toBeNull();
		expect(result.values.starts_at).toBe('2027-01-14T18:00');
		expect(result.values.venue_name).toBe('');
	});

	it('passes the checked type and extension of a chosen cover on', async () => {
		const file = new File([new Uint8Array(PNG)], 'bilde.jpg', { type: 'image/jpeg' });
		const result = await readEventForm(form({ cover: file, cover_alt: 'Salen' }), {
			mode: 'event',
			now,
			hasCover: false
		});
		expect(result.ok && result.cover).toEqual({ file, ext: 'png', contentType: 'image/png' });
	});

	it('refuses a cover that is not an image, keeping the typed values', async () => {
		const file = new File(['<svg/>'], 'bilde.png', { type: 'image/png' });
		const result = await readEventForm(form({ cover: file, cover_alt: 'Salen' }), {
			mode: 'event',
			now,
			hasCover: false
		});
		expect(result).toMatchObject({
			ok: false,
			errors: { cover: 'Bildet må være JPEG, PNG eller WebP.' },
			values: { title: 'Julemøte', cover_alt: 'Salen' }
		});
	});

	it('returns validation errors from the form', async () => {
		const result = await readEventForm(form({ ends_at: '2027-01-14T17:00' }), {
			mode: 'event',
			now,
			hasCover: false
		});
		expect(result).toMatchObject({ ok: false, errors: { endsAt: 'Slutt må være etter start.' } });
	});
});
