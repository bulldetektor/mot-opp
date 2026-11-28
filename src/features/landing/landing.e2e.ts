import { expect, test } from '@playwright/test';

test('home page shows MøtOpp in Norwegian', async ({ page }) => {
	await page.goto('/');
	await expect(page.locator('html')).toHaveAttribute('lang', 'nb');
	await expect(page).toHaveTitle('MøtOpp');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('MøtOpp');
	await expect(page.getByRole('heading', { name: 'KSU IT-Forum' })).toBeVisible();
	await expect(page.getByRole('link', { name: 'Se møter på Meetup' })).toHaveAttribute(
		'href',
		'https://www.meetup.com/ksuitf/'
	);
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
