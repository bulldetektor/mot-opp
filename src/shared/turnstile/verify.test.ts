import { describe, expect, it, vi } from 'vitest';
import { verifyTurnstile } from './verify.ts';

const URL_ = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

const sentBody = (init: RequestInit | undefined) => new URLSearchParams(init?.body as string);

const reply = (response: Response) => vi.fn<typeof fetch>().mockResolvedValue(response);

const json = (body: unknown, init?: ResponseInit) =>
	new Response(JSON.stringify(body), { status: 200, ...init });

describe('verifyTurnstile', () => {
	it('posts secret, response and remoteip as form fields and accepts success', async () => {
		const fetchFn = reply(json({ success: true }));
		expect(await verifyTurnstile('tok', 'sec', '203.0.113.7', fetchFn)).toBe(true);

		expect(fetchFn).toHaveBeenCalledTimes(1);
		const [url, init] = fetchFn.mock.calls[0];
		expect(url).toBe(URL_);
		expect(init?.method).toBe('POST');
		const body = sentBody(init);
		expect(Object.fromEntries(body)).toEqual({
			secret: 'sec',
			response: 'tok',
			remoteip: '203.0.113.7'
		});
	});

	it('omits remoteip when the address is unknown', async () => {
		const fetchFn = reply(json({ success: true }));
		await verifyTurnstile('tok', 'sec', null, fetchFn);
		const body = sentBody(fetchFn.mock.calls[0][1]);
		expect(body.has('remoteip')).toBe(false);
	});

	it('rejects a failed verification', async () => {
		const fetchFn = reply(json({ success: false }));
		expect(await verifyTurnstile('tok', 'sec', null, fetchFn)).toBe(false);
	});

	it('rejects an empty token without calling Cloudflare', async () => {
		const fetchFn = vi.fn<typeof fetch>();
		expect(await verifyTurnstile('', 'sec', null, fetchFn)).toBe(false);
		expect(fetchFn).not.toHaveBeenCalled();
	});

	it('rejects when the request fails', async () => {
		const fetchFn = vi.fn<typeof fetch>().mockRejectedValue(new Error('network'));
		expect(await verifyTurnstile('tok', 'sec', null, fetchFn)).toBe(false);
	});

	it('gives up after a timeout and rejects', async () => {
		const timeout = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(AbortSignal.abort());
		const fetchFn = vi.fn<typeof fetch>((_url, init) =>
			init?.signal?.aborted
				? Promise.reject(new DOMException('aborted', 'TimeoutError'))
				: Promise.resolve(json({ success: true }))
		);
		try {
			expect(await verifyTurnstile('tok', 'sec', null, fetchFn)).toBe(false);
			expect(timeout).toHaveBeenCalledWith(5000);
		} finally {
			timeout.mockRestore();
		}
	});

	it('rejects a non-2xx answer', async () => {
		const fetchFn = reply(json({ success: true }, { status: 500 }));
		expect(await verifyTurnstile('tok', 'sec', null, fetchFn)).toBe(false);
	});

	it('rejects a body that is not JSON', async () => {
		const fetchFn = reply(new Response('<html>', { status: 200 }));
		expect(await verifyTurnstile('tok', 'sec', null, fetchFn)).toBe(false);
	});
});
