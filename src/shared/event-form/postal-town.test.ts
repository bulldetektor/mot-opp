import { describe, expect, it, vi } from 'vitest';
import { lookupTown } from './postal-town.ts';

const respond = (body: unknown) =>
	vi.fn(() => Promise.resolve(new Response(JSON.stringify(body)))) as unknown as typeof fetch;

describe('lookupTown', () => {
	it('title-cases the upper-case town from Kartverket', async () => {
		const fetchFn = respond({ adresser: [{ poststed: 'KRISTIANSUND N' }] });
		expect(await lookupTown('6517', fetchFn)).toBe('Kristiansund N');
		expect(fetchFn).toHaveBeenCalledWith(
			'https://ws.geonorge.no/adresser/v1/sok?postnummer=6517&treffPerSide=1',
			expect.anything()
		);
	});

	it('keeps «i» and «og» in lower case', async () => {
		expect(await lookupTown('8622', respond({ adresser: [{ poststed: 'MO I RANA' }] }))).toBe(
			'Mo i Rana'
		);
		expect(await lookupTown('1234', respond({ adresser: [{ poststed: 'FOO OG BAR' }] }))).toBe(
			'Foo og Bar'
		);
	});

	it('returns null without fetching unless the code is four digits', async () => {
		const fetchFn = respond({ adresser: [{ poststed: 'X' }] });
		expect(await lookupTown('651', fetchFn)).toBeNull();
		expect(await lookupTown('65170', fetchFn)).toBeNull();
		expect(await lookupTown('65a7', fetchFn)).toBeNull();
		expect(fetchFn).not.toHaveBeenCalled();
	});

	it('returns null when the request fails', async () => {
		const fetchFn = vi.fn(() => Promise.reject(new Error('offline'))) as unknown as typeof fetch;
		expect(await lookupTown('6517', fetchFn)).toBeNull();
	});

	it('returns null on a bad status, bad JSON or no hit', async () => {
		expect(await lookupTown('6517', respond({ adresser: [] }))).toBeNull();
		expect(await lookupTown('6517', respond({ adresser: [{ poststed: '' }] }))).toBeNull();
		expect(await lookupTown('6517', respond({}))).toBeNull();
		const notJson = vi.fn(() => Promise.resolve(new Response('nope'))) as unknown as typeof fetch;
		expect(await lookupTown('6517', notJson)).toBeNull();
		const failed = vi.fn(() =>
			Promise.resolve(new Response('{}', { status: 500 }))
		) as unknown as typeof fetch;
		expect(await lookupTown('6517', failed)).toBeNull();
	});
});
