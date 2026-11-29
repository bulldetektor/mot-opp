import { expect, test } from '@playwright/test';

// Needs the local Supabase stack with seed data (pnpm db:start && pnpm db:env).

test('forum page shows the forum', async ({ page }) => {
	const res = await page.goto('/ksuitf');
	expect(res?.status()).toBe(200);
	await expect(page).toHaveTitle('KSU IT-Forum · MøtOpp');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('KSU IT-Forum');
	await expect(page.getByText('Faglig forum for IT-folk i Kristiansund')).toBeVisible();
	await expect(page.getByRole('link', { name: 'Alle forum' })).toHaveAttribute('href', '/');
});

test('inactive forum returns Norwegian 404', async ({ page }) => {
	const res = await page.goto('/arkivert');
	expect(res?.status()).toBe(404);
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Fant ikke siden');
});

test('mixed-case forum URL redirects to the lowercase URL', async ({ page }) => {
	const res = await page.goto('/KSUITF');
	expect(res?.request().redirectedFrom()?.url()).toMatch(/\/KSUITF$/);
	expect(new URL(page.url()).pathname).toBe('/ksuitf');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('KSU IT-Forum');
});

test('forum page has no horizontal scroll on mobile', async ({ page }) => {
	await page.setViewportSize({ width: 375, height: 800 });
	await page.goto('/ksuitf');
	const overflow = await page.evaluate(
		() => document.documentElement.scrollWidth - window.innerWidth
	);
	expect(overflow).toBeLessThanOrEqual(0);
});
