import { expect, test } from '@playwright/test';

// Needs the local Supabase stack with seed data (pnpm db:start && pnpm db:env).

test('meeting page shows time, place and description', async ({ page }) => {
	const res = await page.goto('/ksuitf/julemote');
	expect(res?.status()).toBe(200);
	await expect(page).toHaveTitle('Julemøte med lynforedrag · KSU IT-Forum');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Julemøte med lynforedrag');
	await expect(page.getByText(/\d{2}:\d{2}–\d{2}:\d{2}/)).toBeVisible();
	await expect(page.getByText('Kristiansund bibliotek')).toBeVisible();
	await expect(page.getByRole('term').filter({ hasText: 'Hvor' })).toBeVisible();
	await expect(page.getByText('Kaibakken 1', { exact: true })).toBeVisible();
	await expect(page.getByText('6509 Kristiansund', { exact: true })).toBeVisible();
	await expect(page.getByRole('term').filter({ hasText: 'Slik finner du fram' })).toBeVisible();
	await expect(page.getByText('Inngang fra Kaibakken.')).toBeVisible();
	await expect(page.getByRole('link', { name: 'Vis kart' })).toHaveAttribute(
		'href',
		'https://www.openstreetmap.org/?mlat=63.11&mlon=7.73'
	);
	await expect(page.getByRole('heading', { level: 2, name: 'Program' })).toBeVisible();
	await expect(page.getByRole('listitem').filter({ hasText: 'Lynforedrag' })).toBeVisible();
	await expect(page.getByRole('link', { name: 'KSU IT-Forum' })).toHaveAttribute('href', '/ksuitf');
});

test('meeting can be added to a calendar', async ({ page, request }) => {
	await page.goto('/ksuitf/julemote');
	await expect(page.getByRole('link', { name: 'Legg til i kalender' })).toHaveAttribute(
		'href',
		'/ksuitf/julemote/calendar.ics'
	);
	const res = await request.get('/ksuitf/julemote/calendar.ics');
	expect(res.status()).toBe(200);
	expect(res.headers()['content-type']).toContain('text/calendar');
	expect(res.headers()['content-disposition']).toContain('julemote.ics');
	const ics = (await res.text()).replace(/\r\n /g, '');
	expect(ics).toContain('SUMMARY:Julemøte med lynforedrag');
	expect(ics).toContain('LOCATION:Kristiansund bibliotek\\, Kaibakken 1\\, 6509 Kristiansund');
});

test('the same meeting slug works in another forum', async ({ page }) => {
	await page.goto('/testforum/julemote');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Testforumets julemøte');
});

for (const path of [
	'/ksuitf/utkast',
	'/testforum/var-2026',
	'/arkivert/gammelt',
	'/ksuitf/finnes-ikke'
]) {
	test(`hidden or unknown meeting ${path} returns Norwegian 404`, async ({ page }) => {
		const res = await page.goto(path);
		expect(res?.status()).toBe(404);
		await expect(page.getByRole('heading', { level: 1 })).toHaveText('Fant ikke siden');
	});
}

test('meeting URL with Norwegian characters gives 404, not a redirect loop', async ({
	page,
	request
}) => {
	// Browsers may normalise the escape themselves; an HTTP client (like curl) does not.
	const res = await request.get('/ksuitf/julem%C3%B8te', { maxRedirects: 0 });
	expect(res.status()).toBe(404);

	await page.goto('/ksuitf/julem%C3%B8te');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Fant ikke siden');
});

test('calendar file of a draft returns 404', async ({ request }) => {
	expect((await request.get('/ksuitf/utkast/calendar.ics')).status()).toBe(404);
});

test('cancelled meeting is clearly marked', async ({ page }) => {
	await page.goto('/ksuitf/avlyst-mote');
	await expect(page.getByText('Møtet er avlyst.')).toBeVisible();
});

test('historical meeting shows the attendee count', async ({ page }) => {
	await page.goto('/ksuitf/var-2026');
	await expect(page.getByText('42 deltakere')).toBeVisible();
});

test('meeting page has no horizontal scroll on mobile', async ({ page }) => {
	await page.setViewportSize({ width: 375, height: 800 });
	await page.goto('/ksuitf/julemote');
	const overflow = await page.evaluate(
		() => document.documentElement.scrollWidth - window.innerWidth
	);
	expect(overflow).toBeLessThanOrEqual(0);
});
