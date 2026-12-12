import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { organizerState } from '#shared/testing/auth-state.ts';
import { dateIn, fillWhen } from '#shared/testing/event-form.ts';
import { freshAddress, open, signIn } from '#shared/testing/mailpit.ts';

// Needs the local Supabase stack with seed data (pnpm db:start && pnpm db:env).
// The seed organizers can get one sign-in e-mail per 60 s, so they are signed in once per
// run by the setup project (auth.setup.ts); the organizer tests reuse those sessions.

const COVER = 'src/shared/testing/fixtures/cover.png';

test('anonymous visitors get 404 in the admin area', async ({ request }) => {
	expect((await request.get('/admin/ksuitf')).status()).toBe(404);
	expect((await request.get('/admin/ksuitf/events/new')).status()).toBe(404);
});

test('a member who is not an organizer gets 404', async ({ page, request }) => {
	await signIn(page, request, freshAddress('member'));
	// Follow KSU IT-Forum on /me, which makes the visitor a member.
	await page.getByRole('switch', { name: 'KSU IT-Forum' }).click();
	await expect(page.getByRole('switch', { name: 'KSU IT-Forum' })).toBeChecked();
	await expect(page.getByRole('link', { name: /Administrer/ })).toHaveCount(0);
	expect((await page.goto('/admin/ksuitf'))?.status()).toBe(404);
});

test.describe('organizer of ksuitf (seed data, nothing is changed)', () => {
	test.describe.configure({ mode: 'serial' });

	let context: BrowserContext;
	let page: Page;
	let secretDraftUrl = '';

	test.beforeAll(async ({ browser }) => {
		context = await browser.newContext({ storageState: organizerState.ksuitf });
		page = await context.newPage();
	});

	test.afterAll(async () => {
		await context.close();
	});

	test('/me links to the admin overview of the organized forum only', async () => {
		await open(page, '/me');
		await expect(page.getByRole('link', { name: 'Administrer Testforum' })).toHaveCount(0);
		await page.getByRole('link', { name: 'Administrer KSU IT-Forum' }).click();
		await expect(page).toHaveURL('/admin/ksuitf');
		await expect(page.getByRole('heading', { level: 1 })).toHaveText('Møter i KSU IT-Forum');
		const upcoming = page.getByRole('region', { name: 'Kommende' });
		const draft = upcoming.getByRole('listitem').filter({ hasText: 'Hemmelig utkast' });
		await expect(draft.getByText('Utkast', { exact: true })).toBeVisible();
		secretDraftUrl = (await draft.getByRole('link', { name: /Rediger/ }).getAttribute('href'))!;
		expect(secretDraftUrl).toMatch(/^\/admin\/ksuitf\/events\/[0-9a-f-]{36}$/);
		const past = page.getByRole('region', { name: 'Tidligere' });
		await expect(past.getByRole('listitem').filter({ hasText: 'Vårmøte 2026' })).toContainText(
			'42'
		);
	});

	test("an organizer of another forum gets 404 for this forum's admin", async ({ browser }) => {
		const other = await browser.newContext({ storageState: organizerState.testforum });
		const otherPage = await other.newPage();
		await open(otherPage, '/me');
		await expect(otherPage.getByRole('link', { name: 'Administrer Testforum' })).toBeVisible();
		await expect(otherPage.getByRole('link', { name: 'Administrer KSU IT-Forum' })).toHaveCount(0);

		expect((await otherPage.goto('/admin/testforum'))?.status()).toBe(200);
		expect((await otherPage.goto('/admin/ksuitf'))?.status()).toBe(404);
		expect((await otherPage.goto(secretDraftUrl))?.status()).toBe(404);

		// Actions have their own guard: a direct delete of the other forum's draft is refused.
		const res = await other.request.post(`${secretDraftUrl}?/delete`, {
			headers: { origin: 'http://localhost:4173' },
			form: {}
		});
		expect(res.status()).toBe(404);
		await other.close();

		await open(page, secretDraftUrl);
		await expect(page.getByLabel('Tittel')).toHaveValue('Hemmelig utkast');
	});

	test("the ksuitf and e2e-admin organizers get 404 in each other's admin", async ({ browser }) => {
		expect((await page.goto('/admin/e2e-admin'))?.status()).toBe(404);
		const other = await browser.newContext({ storageState: organizerState.e2eAdmin });
		const otherPage = await other.newPage();
		expect((await otherPage.goto('/admin/e2e-admin'))?.status()).toBe(200);
		expect((await otherPage.goto('/admin/ksuitf'))?.status()).toBe(404);
		expect((await otherPage.goto(secretDraftUrl))?.status()).toBe(404);
		await other.close();
	});
});

// Meetings are created only in the e2e-admin forum, so the other forums' public lists
// stay exact even when a test here fails halfway.
test.describe('organizers create and edit meetings', () => {
	test.describe.configure({ mode: 'serial' });

	let context: BrowserContext;
	let page: Page;
	let editUrl = '';
	let coverSrc = '';

	test.beforeAll(async ({ browser }) => {
		context = await browser.newContext({ storageState: organizerState.e2eAdmin });
		page = await context.newPage();
	});

	test.afterAll(async () => {
		await context.close();
	});

	test('a missing date is refused and the typed values are kept', async () => {
		await open(page, '/admin/e2e-admin/events/new');
		await page.getByLabel('Tittel').fill('Uten dato');
		await page.getByLabel('Gateadresse').fill('Storgata 1');
		await page.getByRole('button', { name: 'Lagre utkast' }).click();
		await expect(page.getByText('Velg dato.')).toBeVisible();
		await expect(page.getByText('Velg starttidspunkt.')).toBeVisible();
		await expect(page).toHaveURL('/admin/e2e-admin/events/new');
		await expect(page.getByLabel('Tittel')).toHaveValue('Uten dato');
		await expect(page.getByLabel('Gateadresse')).toHaveValue('Storgata 1');
	});

	test('the form has date, 24-hour start, duration and no web address field', async () => {
		await open(page, '/admin/e2e-admin/events/new');
		await expect(page.getByLabel('Adresse', { exact: true })).toHaveCount(0);
		await expect(page.getByLabel('Varighet')).toHaveValue('120');
		const options = await page.getByLabel('Start').locator('option').allTextContents();
		expect(options).toContain('19:00');
		expect(options.some((text) => /AM|PM/i.test(text))).toBe(false);
		await expect(
			page.getByLabel('Varighet').locator('option', { hasText: '1,5 timer' })
		).toHaveCount(1);
	});

	test('postal code, town, location and directions are saved and shown again', async () => {
		await page.route('https://ws.geonorge.no/**', (route) => route.abort());
		await open(page, '/admin/e2e-admin/events/new');
		await page.getByLabel('Tittel').fill('Adressemøte');
		await fillWhen(page, { date: dateIn(46), start: '19:00', duration: '90' });
		await page.getByLabel('Gateadresse').fill('Kaibakken 1');
		await page.getByLabel('Postnummer').fill('6517');
		await page.getByLabel('Poststed').fill('Kristiansund');
		await page.getByLabel('Lokasjon').fill('Kontali Analyse');
		await page.getByLabel('Slik finner du fram').fill('Inngang fra baksiden.');
		await page.getByRole('button', { name: 'Lagre utkast' }).click();
		await expect(page).toHaveURL(/\/admin\/e2e-admin\/events\/[0-9a-f-]{36}$/);
		const url = new URL(page.url()).pathname;

		await page.goto(url);
		await expect(page.getByLabel('Gateadresse')).toHaveValue('Kaibakken 1');
		await expect(page.getByLabel('Postnummer')).toHaveValue('6517');
		await expect(page.getByLabel('Poststed')).toHaveValue('Kristiansund');
		await expect(page.getByLabel('Lokasjon')).toHaveValue('Kontali Analyse');
		await expect(page.getByLabel('Slik finner du fram')).toHaveValue('Inngang fra baksiden.');
		await expect(page.getByLabel('Start')).toHaveValue('19:00');
		await expect(page.getByLabel('Varighet')).toHaveValue('90');
		await expect(
			page.getByText('Nettadressen lages fra tittelen når møtet publiseres.')
		).toBeVisible();
		await page.unroute('https://ws.geonorge.no/**');

		page.once('dialog', (dialog) => void dialog.accept());
		await page.getByRole('button', { name: 'Slett møtet' }).click();
		await expect(page).toHaveURL('/admin/e2e-admin');
	});

	test('the town is filled in from the postal code, but a typed town is kept', async () => {
		await page.route('https://ws.geonorge.no/**', (route) =>
			route.fulfill({ json: { adresser: [{ poststed: 'KRISTIANSUND N' }] } })
		);
		await open(page, '/admin/e2e-admin/events/new');
		await page.getByLabel('Postnummer').fill('6517');
		await expect(page.getByLabel('Poststed')).toHaveValue('Kristiansund N');

		await page.getByLabel('Poststed').fill('Egen by');
		await page.getByLabel('Postnummer').fill('6518');
		await expect(page.getByLabel('Postnummer')).toHaveValue('6518');
		await expect(page.getByLabel('Poststed')).toHaveValue('Egen by');
		await page.unroute('https://ws.geonorge.no/**');
	});

	test('creates a draft with a description and a cover image', async () => {
		await open(page, '/admin/e2e-admin');
		await page.getByRole('link', { name: 'Nytt møte' }).click();
		await expect(page).toHaveURL('/admin/e2e-admin/events/new');
		await expect(page.getByRole('heading', { level: 1 })).toHaveText('Nytt møte');

		await page.getByLabel('Tittel').fill('E2E-møte');
		await fillWhen(page, { date: dateIn(45), start: '18:00' });
		await page.getByLabel('Lokasjon').fill('Testlokalet');

		const editor = page.getByRole('textbox', { name: 'Beskrivelse', exact: true });
		await editor.click();
		await page.keyboard.type('Velkommen til ');
		await page.getByRole('button', { name: 'Fet' }).click();
		await page.keyboard.type('fet tekst');

		await page.getByLabel('Velg bilde').setInputFiles(COVER);
		await expect(page.getByAltText('Forhåndsvisning av bildet')).toHaveJSProperty(
			'naturalWidth',
			1600
		);
		await page.getByLabel('Beskrivelse av bildet').fill('Et blått bilde');
		await page.getByRole('button', { name: 'Lagre utkast' }).click();

		await expect(page).toHaveURL(/\/admin\/e2e-admin\/events\/[0-9a-f-]{36}$/);
		editUrl = new URL(page.url()).pathname;
		await expect(page.getByRole('heading', { level: 1 })).toHaveText('Rediger møte');
		await expect(page.getByText('Utkast', { exact: true })).toBeVisible();
		await expect(editor.locator('strong')).toHaveText('fet tekst');
		await expect(editor).toContainText('Velkommen til fet tekst');
		await expect(page.getByLabel('Beskrivelse av bildet')).toHaveValue('Et blått bilde');

		// The stored cover is shown from Storage, scaled down to 1600 px in the browser.
		const preview = page.getByAltText('Forhåndsvisning av bildet');
		await expect(preview).toHaveJSProperty('naturalWidth', 1600);
		coverSrc = (await preview.getAttribute('src'))!;
		expect(coverSrc).toContain('/storage/v1/object/public/event-covers/');
		expect(coverSrc).toMatch(/\.webp$/);
	});

	test('the draft is listed in admin and hidden from the public', async () => {
		await open(page, '/admin/e2e-admin');
		const row = page
			.getByRole('listitem')
			.filter({ hasText: 'E2E-møte' })
			.filter({
				has: page.locator(`a[href="${editUrl}"]`)
			});
		await expect(row.getByText('Utkast', { exact: true })).toBeVisible();

		// Even the organizer, whose session can read drafts, does not see it publicly.
		await open(page, '/e2e-admin');
		await expect(page.getByText('E2E-møte')).toHaveCount(0);
		expect((await page.goto('/e2e-admin/e2e-mote'))?.status()).toBe(404);
	});

	test('saves changes on the edit page', async () => {
		await open(page, editUrl);
		await page.getByLabel('Lokasjon').fill('Nytt lokale');
		await page.getByRole('button', { name: 'Lagre utkast' }).click();
		await expect(page.getByText('Lagret', { exact: true })).toBeVisible();
		await page.reload();
		await expect(page.getByLabel('Lokasjon')).toHaveValue('Nytt lokale');
	});

	test('deletes the draft and its cover', async () => {
		await open(page, editUrl);
		page.once('dialog', (dialog) => {
			expect(dialog.message()).toBe('Slette møtet for godt?');
			void dialog.accept();
		});
		await page.getByRole('button', { name: 'Slett møtet' }).click();
		await expect(page).toHaveURL('/admin/e2e-admin');
		await expect(page.locator(`a[href="${editUrl}"]`)).toHaveCount(0);
		expect((await page.goto(editUrl))?.status()).toBe(404);
		expect((await page.request.get(coverSrc)).ok()).toBe(false);
	});
});
