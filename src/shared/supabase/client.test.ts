import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRequestDb } from './client';

const cookies = { getAll: () => [], set: () => {} };

/** Like SvelteKit's event.setHeaders: setting the same header twice throws. */
function strictSetHeaders() {
	const sent: Record<string, string> = {};
	const setHeaders = (headers: Record<string, string>) => {
		for (const [name, value] of Object.entries(headers)) {
			if (name.toLowerCase() in sent) throw new Error(`"${name}" header is already set`);
			sent[name.toLowerCase()] = value;
		}
	};
	return { sent, setHeaders };
}

/** A fake Auth server answering every request with a fresh session. */
function fakeAuthSession() {
	const payload = btoa(JSON.stringify({ sub: 'u1', email: 'a@example.no', exp: 4_000_000_000 }));
	const session = {
		access_token: `e30.${payload.replace(/=+$/, '')}.sig`,
		refresh_token: 'refresh',
		token_type: 'bearer',
		expires_in: 3600,
		expires_at: 4_000_000_000,
		user: { id: 'u1', email: 'a@example.no', aud: 'authenticated', app_metadata: {} }
	};
	return vi.fn(() => Promise.resolve(Response.json(session)));
}

describe('createRequestDb', () => {
	afterEach(() => vi.unstubAllGlobals());

	it('writes session cookies twice in one request without setting a header twice', async () => {
		// E.g. the hook refreshes the token, then a form action signs in or out.
		vi.stubGlobal('fetch', fakeAuthSession());
		const written: string[] = [];
		const { sent, setHeaders } = strictSetHeaders();
		const db = createRequestDb(
			'http://127.0.0.1:55321',
			'sb_publishable_test',
			{ getAll: () => [], set: (name) => written.push(name) },
			setHeaders,
			false
		);

		const first = await db.auth.verifyOtp({ token_hash: 'a', type: 'email' });
		const second = await db.auth.verifyOtp({ token_hash: 'b', type: 'email' });

		expect(first.error).toBeNull();
		expect(second.error).toBeNull();
		expect(written.length).toBeGreaterThanOrEqual(2);
		expect(sent['cache-control']).toContain('no-store');
	});

	it('creates a query client without touching the network', () => {
		const db = createRequestDb(
			'http://127.0.0.1:55321',
			'sb_publishable_test',
			cookies,
			() => {},
			false
		);
		expect(typeof db.from).toBe('function');
	});

	it('gives up quickly when the database is unreachable', { timeout: 20_000 }, async () => {
		// Port 9 (discard) refuses connections. Without limits, supabase-js retries
		// with backoff and every page would hang for ~15 s before the error page.
		const db = createRequestDb(
			'http://127.0.0.1:9',
			'sb_publishable_test',
			cookies,
			() => {},
			false
		);
		const started = Date.now();
		const { error } = await db.from('forums').select('slug');
		expect(error).not.toBeNull();
		expect(Date.now() - started).toBeLessThan(3_000);
	});
});
