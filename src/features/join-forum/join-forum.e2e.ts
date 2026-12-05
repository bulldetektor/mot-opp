import { expect, test } from '@playwright/test';
import {
	freshAddress,
	latestMailTo,
	magicLink,
	mailCountTo,
	open
} from '#shared/testing/mailpit.ts';
import { turnstileReady } from '#shared/testing/turnstile.ts';

// Needs the local Supabase stack with seed data (pnpm db:start && pnpm db:env).

test('the join page shows the form with consent text naming the forum', async ({ page }) => {
	await open(page, '/ksuitf/join?source=qr');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Bli med i KSU IT-Forum');
	await expect(page.getByLabel('E-post', { exact: true })).toBeVisible();
	await expect(page.getByLabel('Navn', { exact: true })).toBeVisible();
	await expect(page.getByLabel('Ja, jeg vil få e-post om møter i KSU IT-Forum.')).toBeVisible();
});

test('submitting without consent shows an error and sends no e-mail', async ({ page, request }) => {
	const email = freshAddress('noconsent');
	await open(page, '/ksuitf/join');
	await page.getByLabel('E-post', { exact: true }).fill(email);
	await page.getByLabel('Navn', { exact: true }).fill('Ola Nordmann');
	await turnstileReady(page);
	await page.getByRole('button', { name: 'Bli med' }).click();

	await expect(page.getByText('Du må samtykke for å bli med.')).toBeVisible();
	await expect(page.getByLabel('Navn', { exact: true })).toHaveValue('Ola Nordmann');
	expect(await mailCountTo(request, email)).toBe(0);
});

test('a valid submit sends one e-mail whose link leads on to the confirm page', async ({
	page,
	request
}) => {
	const email = freshAddress('join');
	await open(page, '/ksuitf/join?source=qr');
	await page.getByLabel('E-post', { exact: true }).fill(email);
	await page.getByLabel('Navn', { exact: true }).fill('Ola Nordmann');
	await page.getByLabel('Ja, jeg vil få e-post om møter i KSU IT-Forum.').check();
	await turnstileReady(page);
	await page.getByRole('button', { name: 'Bli med' }).click();

	await expect(
		page.getByText('Sjekk e-posten din. Vi har sendt deg en lenke for å bekrefte.')
	).toBeVisible();
	expect((await latestMailTo(request, email)).Subject).toBe('Bekreft e-postadressen din på MøtOpp');
	expect(await mailCountTo(request, email)).toBe(1);
	const link = await magicLink(request, email);
	expect(link.searchParams.get('next')).toBe('/ksuitf/join/confirm?source=qr');
});

test('the forum page shows the join form to signed-out visitors', async ({ page }) => {
	await open(page, '/ksuitf');
	await expect(page.getByRole('button', { name: 'Bli med' })).toBeVisible();
	await expect(page.getByLabel('Ja, jeg vil få e-post om møter i KSU IT-Forum.')).toBeVisible();
});

test('an inactive forum cannot be joined', async ({ page }) => {
	const res = await page.goto('/arkivert/join');
	expect(res?.status()).toBe(404);
});
