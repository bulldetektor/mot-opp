import { existsSync } from 'node:fs';
import { defineConfig } from '@playwright/test';

// Tests read MAILPIT_URL and the local Supabase URL/key from .env (pnpm db:env).
if (existsSync('.env')) process.loadEnvFile('.env');

export default defineConfig({
	// GitHub's runner has 4 cores; Playwright's default (half the cores) would use only 2.
	workers: process.env.CI ? 4 : undefined,
	webServer: { command: 'pnpm build && pnpm preview', port: 4173, timeout: 180_000 },
	// localhost, not 127.0.0.1: session cookies drop the secure flag only for localhost.
	use: { baseURL: 'http://localhost:4173' },
	projects: [
		// Signs the seed organizers in once; organizer tests reuse the saved sessions.
		{ name: 'setup', testMatch: '**/auth.setup.ts' },
		{ name: 'e2e', testMatch: '**/*.e2e.{ts,js}', dependencies: ['setup'] }
	]
});
