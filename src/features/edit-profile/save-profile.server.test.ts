import { describe, expect, it, vi } from 'vitest';
import type { Db } from '#shared/supabase/client.ts';
import { saveProfile } from './save-profile.server';

function dbWith(result: { data: unknown; error: unknown } = { data: [{ id: 'u1' }], error: null }) {
	const select = vi.fn().mockResolvedValue(result);
	const eq = vi.fn(() => ({ select }));
	const update = vi.fn(() => ({ eq }));
	const from = vi.fn(() => ({ update }));
	const getClaims = vi.fn().mockResolvedValue({ data: { claims: { sub: 'u1' } }, error: null });
	return { db: { from, auth: { getClaims } } as unknown as Db, from, update, eq, select };
}

const form = (fields: Record<string, string>) => {
	const data = new FormData();
	for (const [k, v] of Object.entries(fields)) data.set(k, v);
	return data;
};

describe('saveProfile', () => {
	it('saves trimmed values and turns an empty company into null', async () => {
		const { db, update, eq } = dbWith();
		const result = await saveProfile(db, form({ name: '  Kari Nordmann ', company: '   ' }));
		expect(result).toEqual({ ok: true });
		expect(update).toHaveBeenCalledWith({ name: 'Kari Nordmann', company: null });
		expect(eq).toHaveBeenCalledWith('id', 'u1');
	});

	it('requires a name', async () => {
		const { db, update } = dbWith();
		expect(await saveProfile(db, form({ name: '  ', company: '' }))).toEqual({
			ok: false,
			errors: { name: 'Skriv inn navnet ditt.' }
		});
		expect(update).not.toHaveBeenCalled();
	});

	it('limits name and company to 100 characters', async () => {
		const { db, update } = dbWith();
		expect(
			await saveProfile(db, form({ name: 'a'.repeat(101), company: 'b'.repeat(101) }))
		).toEqual({
			ok: false,
			errors: { name: 'Navnet kan være maks 100 tegn.', company: 'Firma kan være maks 100 tegn.' }
		});
		expect(update).not.toHaveBeenCalled();
		expect(
			await saveProfile(db, form({ name: 'a'.repeat(100), company: 'b'.repeat(100) }))
		).toEqual({ ok: true });
	});

	it('throws, logging only status and code, when the update fails', async () => {
		const log = vi.spyOn(console, 'error').mockImplementation(() => {});
		const { db } = dbWith({ data: null, error: { code: '42501', message: 'ola@example.no' } });
		await expect(saveProfile(db, form({ name: 'Ola' }))).rejects.toThrow();
		expect(log).toHaveBeenCalledWith('Could not save profile: 42501');
		expect(JSON.stringify(log.mock.calls)).not.toContain('ola@');
		log.mockRestore();
	});

	it('throws instead of reporting success when no row was updated', async () => {
		const log = vi.spyOn(console, 'error').mockImplementation(() => {});
		const { db } = dbWith({ data: [], error: null });
		await expect(saveProfile(db, form({ name: 'Ola' }))).rejects.toThrow();
		expect(log).toHaveBeenCalledWith('Could not save profile: no row updated');
		log.mockRestore();
	});
});
