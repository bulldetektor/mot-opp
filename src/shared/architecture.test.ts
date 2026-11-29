import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';

/*
 * Verifies the vertical slice boundaries enforced by eslint-plugin-boundaries.
 * Only boundaries/* rules run, without type information, so the fixture files
 * named in filePath do not need to exist (import targets must).
 */
const eslint = new ESLint({
	cwd: process.cwd(),
	ruleFilter: ({ ruleId }) => ruleId.startsWith('boundaries/'),
	overrideConfig: {
		languageOptions: { parserOptions: { projectService: false, project: null } }
	}
});

async function boundaryErrors(code: string, filePath: string): Promise<string[]> {
	const [result] = await eslint.lintText(code, { filePath });
	return result.messages.map((m) => `${m.ruleId}: ${m.message}`);
}

describe('slice boundaries', { timeout: 30_000 }, () => {
	it('lets a route import a slice entry point and shared code', async () => {
		const code = [
			`import { PortalPage } from '#features/portal';`,
			`import { parseSiteUrl } from '#shared/config.ts';`,
			`export { PortalPage, parseSiteUrl };`
		].join('\n');
		expect(await boundaryErrors(code, 'src/routes/fixture/+page.ts')).toEqual([]);
	});

	it('lets a slice import shared code and its own files', async () => {
		const code = [
			`import { parseSiteUrl } from '#shared/config.ts';`,
			`import Page from './PortalPage.svelte';`,
			`export { parseSiteUrl, Page };`
		].join('\n');
		expect(await boundaryErrors(code, 'src/features/portal/fixture.ts')).toEqual([]);
	});

	it('lets a slice import another slice through its entry point', async () => {
		const code = `export { PortalPage } from '#features/portal';`;
		expect(await boundaryErrors(code, 'src/features/other/fixture.ts')).toEqual([]);
	});

	it("forbids importing another slice's internals", async () => {
		const code = `export { default } from '../portal/PortalPage.svelte';`;
		expect(await boundaryErrors(code, 'src/features/other/fixture.ts')).toEqual([
			expect.stringMatching(/^boundaries\/dependencies: /)
		]);
	});

	it('forbids shared code from importing a slice', async () => {
		const code = `export { PortalPage } from '#features/portal';`;
		expect(await boundaryErrors(code, 'src/shared/fixture.ts')).toEqual([
			expect.stringMatching(/^boundaries\/dependencies: /)
		]);
	});

	it('forbids shared Svelte components from importing a slice', async () => {
		const code = `<script lang="ts">\n\timport { PortalPage } from '#features/portal';\n</script>\n\n<PortalPage />\n`;
		expect(await boundaryErrors(code, 'src/shared/ui/Fixture.svelte')).toEqual([
			expect.stringMatching(/^boundaries\/dependencies: /)
		]);
	});

	it("forbids app root files (e.g. hooks) from importing a slice's internals", async () => {
		const code = `export { default } from './features/portal/PortalPage.svelte';`;
		expect(await boundaryErrors(code, 'src/hooks.server.ts')).toEqual([
			expect.stringMatching(/^boundaries\/dependencies: /)
		]);
	});

	it('lets app root files import a slice entry point and shared code', async () => {
		const code = [
			`import { PortalPage } from '#features/portal';`,
			`import { parseSiteUrl } from '#shared/config.ts';`,
			`export { PortalPage, parseSiteUrl };`
		].join('\n');
		expect(await boundaryErrors(code, 'src/hooks.server.ts')).toEqual([]);
	});

	it('flags source files outside the known areas', async () => {
		const code = `export const x = 1;`;
		expect(await boundaryErrors(code, 'src/features/stray.ts')).toEqual([
			expect.stringMatching(/^boundaries\/no-unknown-files: /)
		]);
	});

	it("lets a route's server load import a slice's server entry point", async () => {
		const code = `export * from '#features/portal/server';`;
		expect(await boundaryErrors(code, 'src/routes/fixture/+page.server.ts')).toEqual([]);
	});

	it("forbids shared code from importing a slice's server entry point", async () => {
		const code = `export * from '#features/portal/server';`;
		expect(await boundaryErrors(code, 'src/shared/fixture.ts')).toEqual([
			expect.stringMatching(/^boundaries\/dependencies: /)
		]);
	});

	it('forbids shared code from importing a slice by relative path', async () => {
		const code = `export { PortalPage } from '../features/portal/index.ts';`;
		expect(await boundaryErrors(code, 'src/shared/fixture.ts')).toEqual([
			expect.stringMatching(/^boundaries\/dependencies: /)
		]);
	});
});
