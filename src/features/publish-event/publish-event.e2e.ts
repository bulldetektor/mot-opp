import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { organizerState } from '#shared/testing/auth-state.ts';
import { open } from '#shared/testing/mailpit.ts';

// Needs the local Supabase stack with seed data (pnpm db:start && pnpm db:env). The
// organizer session comes from the setup project (auth.setup.ts).
// The meeting gets a unique address per run. It ends as an unpublished draft: once
// published_at is set, organizers cannot delete it.

const COVER = 'src/shared/testing/fixtures/cover.png';

/** A datetime-local value `days` from now (read as Oslo time by the form). */
function local(days: number, hour: number): string {
	const date = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
	return `${date.toISOString().slice(0, 10)}T${String(hour).padStart(2, '0')}:00`;
}

test.describe('publishing', () => {
	test.describe.configure({ mode: 'serial' });

	let context: BrowserContext;
	let page: Page;
	const slug = `e2e-publish-${Date.now()}`;
	const publicUrl = `/e2e-admin/${slug}`;
	const icsUrl = `${publicUrl}/calendar.ics`;
	let editUrl = '';

	test.beforeAll(async ({ browser }) => {
		context = await browser.newContext({ storageState: organizerState.e2eAdmin });
		page = await context.newPage();
	});

	test.afterAll(async () => {
		await context.close();
	});

	test('publishes a draft: listed, with cover and description, ics SEQUENCE:0', async () => {
		await open(page, '/admin/e2e-admin/events/new');
		await page.getByLabel('Tittel').fill('Publiseringsmøte');
		await page.getByLabel('Adresse', { exact: true }).fill(slug);
		await page.getByLabel('Start').fill(local(50, 18));
		await page.getByLabel('Slutt').fill(local(50, 20));
		await page.getByLabel('Sted').fill('Testlokalet');
		const editor = page.getByRole('textbox', { name: 'Beskrivelse', exact: true });
		await editor.click();
		await page.keyboard.type('Beskrivelse av publiseringsmøtet');
		await page.getByLabel('Velg bilde').setInputFiles(COVER);
		await page.getByLabel('Beskrivelse av bildet').fill('Et blått bilde');
		await page.getByRole('button', { name: 'Lagre utkast' }).click();
		await expect(page).toHaveURL(/\/admin\/e2e-admin\/events\/[0-9a-f-]{36}$/);
		editUrl = new URL(page.url()).pathname;
		await expect(page.getByRole('button', { name: 'Gjør om til utkast' })).toHaveCount(0);

		await page.getByRole('button', { name: 'Publiser' }).click();
		await expect(page.getByText(/Publisert\. Møtet vises nå på/)).toBeVisible();
		await expect(page.getByRole('link', { name: 'forumsiden' })).toHaveAttribute(
			'href',
			'/e2e-admin'
		);
		await expect(page.getByText('Publisert', { exact: true })).toBeVisible();
		await expect(page.getByLabel('Adresse', { exact: true })).toHaveAttribute('readonly', '');
		await expect(page.getByText('Adressen er låst etter publisering.')).toBeVisible();
		await expect(page.getByRole('button', { name: 'Publiser' })).toHaveCount(0);
		await expect(page.getByRole('button', { name: 'Lagre', exact: true })).toBeVisible();

		await open(page, '/e2e-admin');
		const upcoming = page.getByRole('region', { name: 'Kommende møter' });
		await expect(
			upcoming.getByRole('listitem').filter({ hasText: 'Publiseringsmøte' })
		).toHaveCount(1);

		await open(page, publicUrl);
		await expect(page.getByRole('heading', { level: 1 })).toHaveText('Publiseringsmøte');
		await expect(page.getByText('Beskrivelse av publiseringsmøtet')).toBeVisible();
		await expect(page.getByAltText('Et blått bilde')).toBeVisible();

		const ics = await page.request.get(icsUrl);
		expect(ics.status()).toBe(200);
		expect(await ics.text()).toContain('SEQUENCE:0');
	});

	test('an edit after publishing bumps SEQUENCE; the address stays locked', async () => {
		await open(page, editUrl);
		await page.getByLabel('Tittel').fill('Publiseringsmøte endret');
		await expect(page.getByLabel('Adresse', { exact: true })).toHaveValue(slug);
		await page.getByRole('button', { name: 'Lagre', exact: true }).click();
		await expect(page.getByText('Lagret', { exact: true })).toBeVisible();

		const ics = await (await page.request.get(icsUrl)).text();
		expect(ics).toContain('SEQUENCE:1');
		expect(ics).toContain('SUMMARY:Publiseringsmøte endret');
	});

	test('«Gjør om til utkast» with an invalid edit shows the error and keeps it published', async () => {
		await open(page, editUrl);
		await page.getByLabel('Slutt').fill(local(49, 20));
		await page.getByRole('button', { name: 'Gjør om til utkast' }).click();
		await expect(page.getByText('Slutt må være etter start.')).toBeVisible();
		await expect(page.getByText('Publisert', { exact: true })).toBeVisible();
		expect((await page.request.get(publicUrl)).status()).toBe(200);
	});

	test('«Gjør om til utkast» saves the edits and hides the meeting from the public pages', async () => {
		await open(page, editUrl);
		await page.getByLabel('Tittel').fill('Publiseringsmøte som utkast');
		await page.getByRole('button', { name: 'Gjør om til utkast' }).click();
		await expect(page.getByText('Møtet er nå et utkast.')).toBeVisible();
		await expect(page.getByText('Utkast', { exact: true })).toBeVisible();
		await expect(page.getByRole('button', { name: 'Publiser' })).toBeVisible();
		await page.reload();
		await expect(page.getByLabel('Tittel')).toHaveValue('Publiseringsmøte som utkast');

		// Gone from the list even for the organizer, whose session can read drafts.
		await open(page, '/e2e-admin');
		await expect(page.getByText('Publiseringsmøte')).toHaveCount(0);
		expect((await page.goto(publicUrl))?.status()).toBe(404);
		expect((await page.request.get(icsUrl)).status()).toBe(404);
		const feed = await page.request.get('/e2e-admin/calendar.ics');
		expect(await feed.text()).not.toContain(slug);
		expect(await feed.text()).not.toContain('Publiseringsmøte');
	});
});
