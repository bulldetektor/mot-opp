import { expect, test } from '@playwright/test';
import { freshAddress, signIn } from '#shared/testing/mailpit.ts';

// Needs the local Supabase stack (pnpm db:start && pnpm db:env); see shared/testing/mailpit.ts.

test('/me sends signed-out visitors to the log-in page', async ({ request }) => {
	const res = await request.get('/me', { maxRedirects: 0 });
	expect(res.status()).toBe(303);
	expect(res.headers()['location']).toBe('/log-in?next=%2Fme');
});

test('shows the e-mail and saves name and company', async ({ page, request }) => {
	const email = freshAddress('profile');
	await signIn(page, request, email);

	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Min side');
	await expect(page.getByText(email, { exact: true })).toBeVisible();
	await expect(page.getByText('E-postadressen brukes til innlogging.')).toBeVisible();

	await page.getByLabel('Navn').fill('Kari Nordmann');
	await page.getByLabel('Firma').fill('Kontoret AS');
	await page.getByRole('button', { name: 'Lagre' }).click();
	await expect(page.getByText('Lagret.')).toBeVisible();

	await page.reload();
	await expect(page.getByLabel('Navn')).toHaveValue('Kari Nordmann');
	await expect(page.getByLabel('Firma')).toHaveValue('Kontoret AS');
	await expect(page.getByText('Lagret.')).toHaveCount(0);
});

test('/me is never cached: back after «Logg ut» must not show it', async ({ page, request }) => {
	await signIn(page, request, freshAddress('nocache'));
	const res = await page.request.get('/me');
	expect(res.status()).toBe(200);
	expect(res.headers()['cache-control']).toContain('no-store');
	expect(res.headers()['cache-control']).toContain('private');
});

test('an empty name is refused and nothing is saved', async ({ page, request }) => {
	await signIn(page, request, freshAddress('empty'));
	await page.getByLabel('Navn').fill('Kari Nordmann');
	await page.getByRole('button', { name: 'Lagre' }).click();
	await expect(page.getByText('Lagret.')).toBeVisible();

	await page.getByLabel('Navn').fill('   ');
	await page.getByLabel('Firma').fill('Ikke lagret AS');
	await page.getByRole('button', { name: 'Lagre' }).click();
	await expect(page.getByText('Skriv inn navnet ditt.')).toBeVisible();
	await expect(page.getByText('Lagret.')).toHaveCount(0);

	await page.reload();
	await expect(page.getByLabel('Navn')).toHaveValue('Kari Nordmann');
	await expect(page.getByLabel('Firma')).toHaveValue('');
});

test('a too long name is refused', async ({ page, request }) => {
	await signIn(page, request, freshAddress('long'));
	await page.getByLabel('Navn').fill('a'.repeat(101));
	await page.getByRole('button', { name: 'Lagre' }).click();
	await expect(page.getByText('Navnet kan være maks 100 tegn.')).toBeVisible();
});

test("a second user cannot see the first user's name", async ({ browser }) => {
	const first = await browser.newContext();
	const second = await browser.newContext();
	const [pageA, pageB] = [await first.newPage(), await second.newPage()];

	await signIn(pageA, first.request, freshAddress('alice'));
	await pageA.getByLabel('Navn').fill('Hemmelig Person');
	await pageA.getByRole('button', { name: 'Lagre' }).click();
	await expect(pageA.getByText('Lagret.')).toBeVisible();

	await signIn(pageB, second.request, freshAddress('bob'));
	await expect(pageB.getByLabel('Navn')).toHaveValue('');
	await expect(pageB.getByText('Hemmelig Person')).toHaveCount(0);

	await first.close();
	await second.close();
});
