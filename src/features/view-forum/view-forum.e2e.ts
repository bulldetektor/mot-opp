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

test('mixed-case URL redirects with 308 to the lowercase URL and keeps the query', async ({
	page,
	request
}) => {
	const res = await request.get('/KSUITF?source=qr', { maxRedirects: 0 });
	expect(res.status()).toBe(308);
	expect(new URL(res.headers()['location'], 'http://x').pathname).toBe('/ksuitf');
	expect(new URL(res.headers()['location'], 'http://x').search).toBe('?source=qr');

	await page.goto('/KSUITF?source=qr');
	expect(new URL(page.url()).pathname + new URL(page.url()).search).toBe('/ksuitf?source=qr');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('KSU IT-Forum');
});

test('forum page lists upcoming meetings, soonest first, without drafts', async ({ page }) => {
	await page.goto('/ksuitf');
	const upcoming = page.getByRole('region', { name: 'Kommende møter' });
	await expect(upcoming.getByRole('heading', { level: 3 })).toHaveText([
		'Julemøte med lynforedrag',
		'Avlyst møte'
	]);
	await expect(upcoming.getByText('Avlyst', { exact: true })).toBeVisible();
	await expect(page.getByText('Hemmelig utkast')).toHaveCount(0);
	await expect(upcoming.getByRole('link', { name: /Julemøte med lynforedrag/ })).toHaveAttribute(
		'href',
		'/ksuitf/julemote'
	);
});

test('forum page lists past meetings with attendee count', async ({ page }) => {
	await page.goto('/ksuitf');
	const past = page.getByRole('region', { name: 'Tidligere møter' });
	await expect(past.getByRole('heading', { level: 3 })).toHaveText(['Vårmøte 2026']);
	await expect(past.getByText('Oppmøte: 42')).toBeVisible();
});

test('forum page shows the RSVP count of a past meeting', async ({ page }) => {
	await page.goto('/e2e-admin');
	const past = page.getByRole('region', { name: 'Tidligere møter' });
	await expect(past.getByRole('link', { name: /Tidligere RSVP-møte/ })).toContainText('1 påmeldt');
});

test('forum without past meetings says so', async ({ page }) => {
	await page.goto('/testforum');
	await expect(
		page.getByRole('region', { name: 'Tidligere møter' }).getByText('Ingen tidligere møter.')
	).toBeVisible();
});

test('forum page has no horizontal scroll on mobile', async ({ page }) => {
	await page.setViewportSize({ width: 375, height: 800 });
	await page.goto('/ksuitf');
	const overflow = await page.evaluate(
		() => document.documentElement.scrollWidth - window.innerWidth
	);
	expect(overflow).toBeLessThanOrEqual(0);
});
