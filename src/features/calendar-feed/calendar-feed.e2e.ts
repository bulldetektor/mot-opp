import { expect, test } from '@playwright/test';

// Needs the local Supabase stack with seed data (pnpm db:start && pnpm db:env).

test('forum calendar feed lists visible meetings only', async ({ request }) => {
	const res = await request.get('/ksuitf/calendar.ics');
	expect(res.status()).toBe(200);
	expect(res.headers()['content-type']).toContain('text/calendar');
	const body = await res.text();
	expect(body.match(/BEGIN:VEVENT/g)).toHaveLength(3);
	expect(body).toContain('SUMMARY:Julemøte med lynforedrag');
	expect(body).toContain('SUMMARY:Vårmøte 2026');
	expect(body).toContain('STATUS:CANCELLED');
	expect(body).not.toContain('Hemmelig utkast');
});

test('calendar feed of an unknown or inactive forum returns 404', async ({ request }) => {
	expect((await request.get('/arkivert/calendar.ics')).status()).toBe(404);
	expect((await request.get('/finnes-ikke/calendar.ics')).status()).toBe(404);
});

test('forum page links to the calendar feed', async ({ page }) => {
	await page.goto('/ksuitf');
	await expect(page.getByRole('link', { name: 'Abonner på kalenderen' })).toHaveAttribute(
		'href',
		'/ksuitf/calendar.ics'
	);
});
