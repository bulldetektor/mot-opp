import prettier from 'eslint-config-prettier';
import path from 'node:path';
import js from '@eslint/js';
import boundaries from 'eslint-plugin-boundaries';
import svelte from 'eslint-plugin-svelte';
import { defineConfig, includeIgnoreFile } from 'eslint/config';
import globals from 'globals';
import ts from 'typescript-eslint';

const gitignorePath = path.resolve(import.meta.dirname, '.gitignore');

export default defineConfig(
	includeIgnoreFile(gitignorePath),
	{
		ignores: [
			'.wolf/',
			'.claude/',
			'.codex/',
			'worker-configuration.d.ts',
			'src/shared/supabase/database.types.ts'
		]
	},
	js.configs.recommended,
	ts.configs.recommendedTypeChecked,
	svelte.configs.recommended,
	prettier,
	svelte.configs.prettier,
	{
		languageOptions: {
			parserOptions: { projectService: true },
			globals: { ...globals.browser, ...globals.node }
		},
		rules: {
			// typescript-eslint strongly recommend that you do not use the no-undef lint rule on TypeScript projects.
			// see: https://typescript-eslint.io/troubleshooting/faqs/eslint/#i-get-errors-from-the-no-undef-rule-about-global-variables-not-being-defined-even-though-there-are-no-typescript-errors
			'no-undef': 'off'
		}
	},
	{
		files: ['**/*.svelte', '**/*.svelte.ts', '**/*.svelte.js'],
		languageOptions: {
			parserOptions: {
				projectService: true,
				extraFileExtensions: ['.svelte'],
				parser: ts.parser
			}
		}
	},
	{
		// Vertical slice boundaries (see docs/superpowers/plans/2026-11-28-motopp-veikart.md):
		// - routes may use a slice's entry point (index.ts) and shared code
		// - a slice may use its own files, shared code and other slices' entry points
		// - shared code may only use shared code
		files: ['src/**/*.{ts,js,svelte}'],
		plugins: { boundaries },
		settings: {
			'import/resolver': { typescript: { alwaysTryTypes: true } },
			// App root files (hooks, env.ts, app.d.ts) are classified as files, not elements.
			'boundaries/files': [{ pattern: 'src/*.{ts,js}', category: 'app' }],
			'boundaries/elements': [
				{ type: 'routes', pattern: 'src/routes', partialMatch: false },
				{ type: 'feature', pattern: 'src/features/*', capture: ['slice'], partialMatch: false },
				{ type: 'shared', pattern: 'src/shared', partialMatch: false }
			]
		},
		rules: {
			// Every source file must belong to app, routes, a slice or shared.
			'boundaries/no-unknown-files': 'error',
			'boundaries/dependencies': [
				'error',
				{
					default: 'disallow',
					policies: [
						{
							from: [{ file: { categories: 'app' } }, { element: { type: 'routes' } }],
							allow: {
								to: [
									{ element: { type: 'shared' } },
									{
										element: { type: 'feature', fileInternalPath: ['index.ts', 'index.server.ts'] }
									}
								]
							}
						},
						{
							from: { element: { type: 'feature' } },
							allow: {
								to: [
									{ element: { type: 'shared' } },
									{
										element: { type: 'feature', fileInternalPath: ['index.ts', 'index.server.ts'] }
									}
								]
							}
						},
						{
							from: { element: { type: 'shared' } },
							allow: { to: { element: { type: 'shared' } } }
						}
					]
				}
			]
		}
	}
);
