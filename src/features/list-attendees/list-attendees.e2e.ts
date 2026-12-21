import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { organizerState } from '#shared/testing/auth-state.ts';
import { freshAddress, signIn } from '#shared/testing/mailpit.ts';

// Needs the local Supabase stack with seed data (pnpm db:start && pnpm db:env).
// Read-only: rsvp.e2e.ts changes RSVPs on rsvp-mote in parallel, so rows are asserted
// with toContainText and no exact counts.

test.describe.configure({ mode: 'serial' });

let context: BrowserContext;
let page: Page;
let attendeesPath = '';

test.beforeAll(async ({ browser }) => {
	context = await browser.newContext({ storageState: organizerState.e2eAdmin });
	page = await context.newPage();
	await page.goto('/admin/e2e-admin');
	await page
		.locator('li')
		.filter({ has: page.getByText('RSVP-møte', { exact: true }) })
		.getByTitle('Deltakere')
		.click();
	await expect(page).toHaveURL(/\/admin\/e2e-admin\/events\/[0-9a-f-]{36}\/attendees$/);
	attendeesPath = new URL(page.url()).pathname;
});

test.afterAll(async () => {
	await context.close();
});

test('the organizer sees who is going, anonymous ones marked', async () => {
	await page.goto(attendeesPath);
	await expect(page.getByRole('heading', { name: 'Deltakere' })).toBeVisible();
	const visible = page.getByRole('row', { name: /Synlig Deltaker/ });
	await expect(visible).toContainText('synlig@e2e-admin.test');
	await expect(visible).toContainText('Nei');
	const anonymous = page.getByRole('row', { name: /Anonym Deltaker/ });
	await expect(anonymous).toContainText('anonym@e2e-admin.test');
	await expect(anonymous).toContainText('Ja');
});

test('the organizer downloads the list as CSV', async () => {
	await page.goto(attendeesPath);
	const download = page.waitForEvent('download');
	await page.getByRole('link', { name: 'Last ned CSV' }).click();
	const file = await download;
	expect(file.suggestedFilename()).toBe('e2e-admin-rsvp-mote-deltakere.csv');
	const stream = await file.createReadStream();
	let text = '';
	for await (const chunk of stream) text += chunk;
	expect(text).toContain('Navn;E-post;Firma;Anonym;Påmeldt');
	expect(text).toContain('synlig@e2e-admin.test');
});

test('the CSV response is private and not cached', async () => {
	const res = await context.request.get(`${attendeesPath}.csv`);
	expect(res.status()).toBe(200);
	expect(res.headers()['content-type']).toBe('text/csv; charset=utf-8');
	expect(res.headers()['cache-control']).toBe('private, no-store');
});

test('anonymous visitors and ordinary members get 404 on the page and the CSV', async ({
	request,
	browser
}) => {
	expect((await request.get(attendeesPath)).status()).toBe(404);
	expect((await request.get(`${attendeesPath}.csv`)).status()).toBe(404);

	const memberContext = await browser.newContext();
	const memberPage = await memberContext.newPage();
	await signIn(memberPage, memberContext.request, freshAddress('attendees'));
	expect((await memberContext.request.get(attendeesPath)).status()).toBe(404);
	expect((await memberContext.request.get(`${attendeesPath}.csv`)).status()).toBe(404);
	await memberContext.close();
});
