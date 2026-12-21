import { expect, test, type Browser } from '@playwright/test';
import { freshAddress, open, signIn } from '#shared/testing/mailpit.ts';

// Needs the local Supabase stack with seed data (pnpm db:start && pnpm db:env).
// This is the only file that changes RSVPs on rsvp-mote; it leaves the meeting as it
// found it, because other files read its counts and names in parallel.

const MEETING = '/e2e-admin/rsvp-mote';

test.describe.configure({ mode: 'serial' });

// The session of the user created in the first signed-in test, shared by the rest.
let storageState: Awaited<ReturnType<import('@playwright/test').BrowserContext['storageState']>>;

async function asUser(browser: Browser, baseURL: string | undefined, javaScriptEnabled = true) {
	const context = await browser.newContext({ baseURL, storageState, javaScriptEnabled });
	return { context, page: await context.newPage() };
}

test('a signed-out visitor sees the count and is asked to log in', async ({ page }) => {
	const res = await page.goto(MEETING);
	expect(res?.headers()['cache-control'] ?? '').not.toContain('private');
	await expect(page.getByText('2 påmeldte')).toBeVisible();
	await expect(page.getByRole('link', { name: 'Logg inn for å se hvem som kommer' })).toBeVisible();
	await expect(page.getByText('Synlig Deltaker')).toHaveCount(0);
	await expect(page.getByRole('link', { name: 'Logg inn for å melde deg på' })).toHaveAttribute(
		'href',
		'/log-in?next=%2Fe2e-admin%2Frsvp-mote'
	);
});

test('a new user signs up, naming themselves', async ({ page, request }) => {
	await signIn(page, request, freshAddress('rsvp'));
	const res = await page.goto(MEETING);
	expect(res?.headers()['cache-control']).toContain('no-store');
	await open(page, MEETING);

	await expect(page.getByText('Synlig Deltaker')).toBeVisible();
	await expect(page.getByText('og 1 anonym')).toBeVisible();

	await page.getByRole('button', { name: 'Meld meg på' }).click();
	await expect(page.getByText('Skriv inn navnet ditt.')).toBeVisible();

	await page.getByLabel('Navn').fill('Ny Deltaker');
	await page.getByRole('button', { name: 'Meld meg på' }).click();
	await expect(page.getByText('Du er påmeldt')).toBeVisible();
	await expect(page.getByText('3 påmeldte')).toBeVisible();
	await expect(page.getByRole('listitem').filter({ hasText: 'Ny Deltaker' })).toBeVisible();
	await expect(page.getByRole('link', { name: 'Følg E2E-forum' })).toBeVisible();

	storageState = await page.context().storageState();
});

test('the user hides their name from others', async ({ browser, baseURL }) => {
	const { context, page } = await asUser(browser, baseURL);
	await open(page, MEETING);
	await page.getByLabel('Vis meg som anonym for andre deltakere', { exact: true }).check();
	await page.getByRole('button', { name: 'Lagre' }).click();
	await expect(page.getByText('Ny Deltaker (du, anonym)')).toBeVisible();
	await expect(page.getByText('3 påmeldte')).toBeVisible();
	await context.close();
});

test('the user withdraws', async ({ browser, baseURL }) => {
	const { context, page } = await asUser(browser, baseURL);
	await open(page, MEETING);
	await page.getByRole('button', { name: 'Meld meg av' }).click();
	await expect(page.getByText('2 påmeldte')).toBeVisible();
	await expect(page.getByRole('button', { name: 'Meld meg på' })).toBeVisible();
	await context.close();
});

test('a past meeting shows the count only', async ({ browser, baseURL }) => {
	const { context, page } = await asUser(browser, baseURL);
	await open(page, '/e2e-admin/rsvp-tidligere');
	await expect(page.getByText('1 påmeldt', { exact: true })).toBeVisible();
	await expect(page.getByText('Synlig Deltaker')).toHaveCount(0);
	await expect(page.getByRole('button', { name: 'Meld meg på' })).toHaveCount(0);
	await context.close();
});

test('signing up and withdrawing work without JavaScript', async ({ browser, baseURL }) => {
	const { context, page } = await asUser(browser, baseURL, false);
	await page.goto(MEETING);
	await page.getByRole('button', { name: 'Meld meg på' }).click();
	await expect(page.getByText('Du er påmeldt')).toBeVisible();
	await expect(page.getByText('3 påmeldte')).toBeVisible();

	await page.getByRole('button', { name: 'Meld meg av' }).click();
	await expect(page.getByText('2 påmeldte')).toBeVisible();
	await expect(page.getByRole('button', { name: 'Meld meg på' })).toBeVisible();
	await context.close();
});

test('a signed-out POST to rsvp goes to log-in', async ({ request, baseURL }) => {
	const res = await request.post(`${MEETING}?/rsvp`, {
		maxRedirects: 0,
		headers: { origin: new URL(baseURL!).origin, accept: 'text/html' },
		form: { event_id: '11111111-1111-4111-8111-111111111111' }
	});
	expect(res.status()).toBe(303);
	expect(res.headers()['location']).toBe('/log-in?next=%2Fe2e-admin%2Frsvp-mote');
});
