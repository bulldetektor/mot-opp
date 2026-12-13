import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { organizerState } from '#shared/testing/auth-state.ts';
import { dateIn, fillWhen } from '#shared/testing/event-form.ts';
import { open } from '#shared/testing/mailpit.ts';

// Needs the local Supabase stack with seed data (pnpm db:start && pnpm db:env). The
// organizer session comes from the setup project (auth.setup.ts).
// The meeting gets a unique title per run (so its address is unique too). It ends as an unpublished draft: once
// published_at is set, organizers cannot delete it.

const COVER = 'src/shared/testing/fixtures/cover.png';

test.describe('publishing', () => {
	test.describe.configure({ mode: 'serial' });

	let context: BrowserContext;
	let page: Page;
	const title = `Publiseringsmøte ${Date.now()}`;
	let publicUrl = '';
	let icsUrl = '';
	let editUrl = '';

	test.beforeAll(async ({ browser }) => {
		context = await browser.newContext({ storageState: organizerState.e2eAdmin });
		page = await context.newPage();
	});

	test.afterAll(async () => {
		await context.close();
	});

	test('publishes a draft: listed, with cover and description, ics SEQUENCE:0', async () => {
		// Keep the postal code lookup off the network; the town is typed in below.
		await page.route('https://ws.geonorge.no/**', (route) => route.abort());
		try {
			await open(page, '/admin/e2e-admin/events/new');
			await page.getByLabel('Tittel').fill(title);
			await fillWhen(page, { date: dateIn(50), start: '18:00' });
			await page.getByLabel('Lokasjon').fill('Testlokalet');
			await page.getByLabel('Postnummer').fill('6517');
			await page.getByLabel('Poststed').fill('Kristiansund');
			await page
				.getByLabel('Slik finner du fram')
				.fill('Ta første til venstre.\nInngang bak huset.');
		} finally {
			await page.unroute('https://ws.geonorge.no/**');
		}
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
		const address = page.getByRole('link', { name: /localhost.*\/e2e-admin\// });
		await expect(page.getByText('Nettadresse', { exact: true })).toBeVisible();
		publicUrl = (await address.getAttribute('href'))!;
		expect(publicUrl).toMatch(/^\/e2e-admin\/publiseringsmote-\d+/);
		icsUrl = `${publicUrl}/calendar.ics`;
		await expect(page.getByRole('button', { name: 'Publiser' })).toHaveCount(0);
		await expect(page.getByRole('button', { name: 'Lagre', exact: true })).toBeVisible();

		await open(page, '/e2e-admin');
		const upcoming = page.getByRole('region', { name: 'Kommende møter' });
		await expect(upcoming.getByRole('listitem').filter({ hasText: title })).toHaveCount(1);

		await open(page, publicUrl);
		await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);
		await expect(page.getByText('Beskrivelse av publiseringsmøtet')).toBeVisible();
		await expect(page.getByAltText('Et blått bilde')).toBeVisible();
		await expect(page.getByText('6517 Kristiansund')).toBeVisible();
		await expect(page.getByText('Ta første til venstre.')).toBeVisible();
		await expect(page.getByText('Inngang bak huset.')).toBeVisible();

		const ics = await page.request.get(icsUrl);
		expect(ics.status()).toBe(200);
		expect(await ics.text()).toContain('SEQUENCE:0');
	});

	test('an edit after publishing bumps SEQUENCE; the web address stays the same', async () => {
		await open(page, editUrl);
		await page.getByLabel('Tittel').fill(`${title} endret`);
		await page.getByRole('button', { name: 'Lagre', exact: true }).click();
		await expect(page.getByText('Lagret', { exact: true })).toBeVisible();
		await expect(page.getByRole('link', { name: /localhost.*\/e2e-admin\// })).toHaveAttribute(
			'href',
			publicUrl
		);

		const ics = await (await page.request.get(icsUrl)).text();
		expect(ics).toContain('SEQUENCE:1');
		expect(ics).toContain(`SUMMARY:${title} endret`);
	});

	test('«Gjør om til utkast» with an invalid edit shows the error and keeps it published', async () => {
		await open(page, editUrl);
		await page.getByLabel('Dato').fill('');
		await page.getByRole('button', { name: 'Gjør om til utkast' }).click();
		await expect(page.getByText('Velg dato.')).toBeVisible();
		await expect(page.getByText('Publisert', { exact: true })).toBeVisible();
		expect((await page.request.get(publicUrl)).status()).toBe(200);
	});

	test('«Gjør om til utkast» saves the edits and hides the meeting from the public pages', async () => {
		await open(page, editUrl);
		await page.getByLabel('Tittel').fill(`${title} som utkast`);
		await page.getByRole('button', { name: 'Gjør om til utkast' }).click();
		await expect(page.getByText('Møtet er nå et utkast.')).toBeVisible();
		await expect(page.getByText('Utkast', { exact: true })).toBeVisible();
		await expect(page.getByRole('button', { name: 'Publiser' })).toBeVisible();
		await page.reload();
		await expect(page.getByLabel('Tittel')).toHaveValue(`${title} som utkast`);

		// Gone from the list even for the organizer, whose session can read drafts.
		await open(page, '/e2e-admin');
		await expect(page.getByText(title)).toHaveCount(0);
		expect((await page.goto(publicUrl))?.status()).toBe(404);
		expect((await page.request.get(icsUrl)).status()).toBe(404);
		const feed = await page.request.get('/e2e-admin/calendar.ics');
		expect(await feed.text()).not.toContain(publicUrl.split('/').pop()!);
		expect(await feed.text()).not.toContain(title);
	});
});
