import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { isoToOsloLocal } from '#shared/format/oslo-time.ts';
import { organizerState } from '#shared/testing/auth-state.ts';
import { open } from '#shared/testing/mailpit.ts';

// Needs the local Supabase stack with seed data (pnpm db:start && pnpm db:env). The
// organizer session comes from the setup project (auth.setup.ts).
// The historical meeting is deleted again. The ordinary meeting in the turnout test is
// published and cannot be deleted; it has a unique address per run.

/** A datetime-local value `hours` from now (read as Oslo time by the form). */
function localAt(hours: number): string {
	return isoToOsloLocal(new Date(Date.now() + hours * 60 * 60 * 1000).toISOString());
}

test.describe('past meetings and turnout', () => {
	test.describe.configure({ mode: 'serial' });

	let context: BrowserContext;
	let page: Page;
	const stamp = Date.now();
	const pastSlug = `e2e-past-${stamp}`;
	const turnoutSlug = `e2e-turnout-${stamp}`;

	test.beforeAll(async ({ browser }) => {
		context = await browser.newContext({ storageState: organizerState.ksuitf });
		page = await context.newPage();
	});

	test.afterAll(async () => {
		await context.close();
	});

	async function fillBasics(title: string, slug: string, start: string, end: string) {
		await page.getByLabel('Tittel').fill(title);
		await page.getByLabel('Adresse', { exact: true }).fill(slug);
		await page.getByLabel('Start').fill(start);
		await page.getByLabel('Slutt').fill(end);
		await page.getByLabel('Sted').fill('Testlokalet');
		const editor = page.getByRole('textbox', { name: 'Beskrivelse', exact: true });
		await editor.click();
		await page.keyboard.type('Beskrivelse');
	}

	test('registers a past meeting; it is listed with its turnout', async () => {
		await open(page, '/admin/ksuitf/events/new?past');
		await expect(page.getByRole('heading', { name: 'Registrer tidligere møte' })).toBeVisible();
		await expect(
			page.getByText('Møtet publiseres med en gang og sender ingen e-post.')
		).toBeVisible();

		await fillBasics('Tidligere testmøte', pastSlug, '2024-03-14T18:00', '2024-03-14T20:00');
		await page.getByLabel('Antall deltakere').fill('41');
		await page.getByRole('button', { name: 'Lagre', exact: true }).click();
		await expect(page).toHaveURL(/\/admin\/ksuitf\/events\/[0-9a-f-]{36}$/);

		await open(page, '/ksuitf');
		const past = page.getByRole('region', { name: 'Tidligere møter' });
		const row = past.getByRole('listitem').filter({ hasText: 'Tidligere testmøte' });
		await expect(row).toHaveCount(1);
		await expect(row.getByText('41 deltakere')).toBeVisible();
	});

	test('a start in the future is refused', async () => {
		await open(page, '/admin/ksuitf/events/new?past');
		await fillBasics('Fremtidig', `${pastSlug}-f`, localAt(48), localAt(50));
		await page.getByLabel('Antall deltakere').fill('3');
		await page.getByRole('button', { name: 'Lagre', exact: true }).click();
		await expect(page.getByText('Et tidligere møte må ha startet.')).toBeVisible();
	});

	test('deletes the past meeting', async () => {
		await open(page, '/admin/ksuitf');
		await page.getByRole('link', { name: /Tidligere testmøte/ }).click();
		page.once('dialog', (dialog) => dialog.accept());
		await page.getByRole('button', { name: 'Slett møtet' }).click();
		await expect(page).toHaveURL(/\/admin\/ksuitf$/);
		await open(page, '/ksuitf');
		await expect(page.getByText('Tidligere testmøte')).toHaveCount(0);
	});

	test('turnout on an ordinary meeting shows on its page', async () => {
		await open(page, '/admin/ksuitf/events/new');
		await fillBasics('Oppmøtemøte', turnoutSlug, localAt(-2), localAt(1));
		await page.getByRole('button', { name: 'Lagre utkast' }).click();
		await expect(page).toHaveURL(/\/admin\/ksuitf\/events\/[0-9a-f-]{36}$/);
		const editUrl = new URL(page.url()).pathname;
		await page.getByRole('button', { name: 'Publiser' }).click();
		await expect(page.getByText(/Publisert\. Møtet vises nå på/)).toBeVisible();

		await page.getByLabel('Faktisk oppmøte').fill('23');
		await page.getByRole('button', { name: 'Lagre', exact: true }).click();
		await expect(page.getByRole('status').filter({ hasText: 'Lagret' })).toBeVisible();

		await open(page, `/ksuitf/${turnoutSlug}`);
		await expect(page.getByText('23 deltakere')).toBeVisible();

		// Back to a draft, so the meeting does not linger in the public lists.
		await open(page, editUrl);
		await page.getByRole('button', { name: 'Gjør om til utkast' }).click();
		await expect(page.getByText('Møtet er nå et utkast.')).toBeVisible();
	});
});
