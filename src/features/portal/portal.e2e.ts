import { expect, test } from '@playwright/test';

// Needs the local Supabase stack with seed data (pnpm db:start && pnpm db:env).

test('home page shows MøtOpp in Norwegian', async ({ page }) => {
	await page.goto('/');
	await expect(page.locator('html')).toHaveAttribute('lang', 'nb');
	await expect(page).toHaveTitle('MøtOpp');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('MøtOpp');
});

test('home page lists active forums from the database by name', async ({ page }) => {
	await page.goto('/');
	const cards = page.getByRole('heading', { level: 3 });
	await expect(cards).toHaveText(['E2E-forum', 'KSU IT-Forum', 'Testforum']);
	await expect(page.getByText('Arkivert forum')).toHaveCount(0);
});

test('forum card links to the forum page and shows its description', async ({ page }) => {
	await page.goto('/');
	const card = page.getByRole('link', { name: /KSU IT-Forum/ });
	await expect(card).toHaveAttribute('href', '/ksuitf');
	await expect(card).toContainText('Faglig forum for IT-folk i Kristiansund');
});

test('no horizontal scroll on mobile', async ({ page }) => {
	await page.setViewportSize({ width: 375, height: 800 });
	await page.goto('/');
	const overflow = await page.evaluate(
		() => document.documentElement.scrollWidth - window.innerWidth
	);
	expect(overflow).toBeLessThanOrEqual(0);
});

test('unknown page returns Norwegian 404', async ({ page }) => {
	const res = await page.goto('/finnes-ikke');
	expect(res?.status()).toBe(404);
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Fant ikke siden');
	await expect(page.getByRole('link', { name: 'Til forsiden' })).toHaveAttribute('href', '/');
});
