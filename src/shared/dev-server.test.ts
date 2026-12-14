import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createServer, type ViteDevServer } from 'vite';

// `pnpm dev` once loaded a second copy of Kit and Svelte on the server, so Kit no longer
// recognised its own redirect() and error() and every redirect became a 500. Only the dev
// server is affected (e2e runs the built app), so this test starts the real one.
describe('the dev server', () => {
	let server: ViteDevServer;
	let base: string;

	beforeAll(async () => {
		server = await createServer({
			configFile: 'vite.config.ts',
			server: { port: 0, strictPort: false },
			logLevel: 'silent'
		});
		await server.listen();
		const address = server.httpServer?.address();
		if (!address || typeof address === 'string') throw new Error('no port');
		base = `http://localhost:${address.port}`;
	}, 120_000);

	afterAll(async () => {
		await server?.close();
	});

	it('answers a signed-out visit to /me with a redirect to sign in', async () => {
		const response = await fetch(`${base}/me`, { redirect: 'manual' });
		expect(response.status).toBe(303);
		expect(response.headers.get('location')).toBe('/log-in?next=%2Fme');
	}, 120_000);
});
