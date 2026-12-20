import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vitest/config';
import adapter from '@sveltejs/adapter-cloudflare';
import { sveltekit } from '@sveltejs/kit/vite';

export default defineConfig({
	plugins: [
		tailwindcss(),
		sveltekit({
			compilerOptions: {
				// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},
			adapter: adapter()
		})
	],
	environments: {
		// Dev only. The Cloudflare adapter makes the server bundle every dependency and pre-bundle
		// them, which gave the server a second copy of Kit and of Svelte: Kit no longer
		// recognised its own redirect() and error() (every redirect became a 500) and
		// <svelte:head> crashed. Keep both out of the pre-bundle so there is one copy of each.
		ssr: { optimizeDeps: { exclude: ['@sveltejs/kit', 'svelte'] } }
	},
	test: {
		expect: { requireAssertions: true },
		projects: [
			{
				extends: './vite.config.ts',
				test: {
					name: 'server',
					environment: 'node',
					include: ['src/**/*.{test,spec}.{js,ts}'],
					exclude: ['src/**/*.svelte.{test,spec}.{js,ts}', 'src/shared/dev-server.test.ts']
				}
			},
			// Starts a real dev server (slow); run with `pnpm test:dev-server`. CI runs it only
			// when the Vite config or the dependencies change.
			{
				extends: './vite.config.ts',
				test: {
					name: 'dev-server',
					environment: 'node',
					include: ['src/shared/dev-server.test.ts']
				}
			}
		]
	}
});
