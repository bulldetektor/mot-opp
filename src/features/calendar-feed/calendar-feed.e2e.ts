import { expect, test, type BrowserContext } from '@playwright/test';
import { freshAddress, signIn } from '#shared/testing/mailpit.ts';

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

/** Marks the session in the cookies as expired, so the next request refreshes it. */
async function expireSession(context: BrowserContext) {
	const parts = (await context.cookies())
		.filter((c) => /^sb-.+-auth-token(\.\d+)?$/.test(c.name))
		.sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }));
	expect(parts.length).toBeGreaterThan(0);
	const base = parts[0].name.replace(/\.\d+$/, '');
	const raw = parts.map((c) => c.value).join('');
	const session = JSON.parse(Buffer.from(raw.replace(/^base64-/, ''), 'base64url').toString()) as {
		expires_at: number;
	};
	session.expires_at = Math.floor(Date.now() / 1000) - 60;
	const value = `base64-${Buffer.from(JSON.stringify(session)).toString('base64url')}`;

	const chunks = value.match(/.{1,3000}/g) ?? [];
	await context.clearCookies({ name: /^sb-.+-auth-token/ });
	await context.addCookies(
		chunks.map((chunk, i) => ({
			...parts[0],
			name: chunks.length === 1 ? base : `${base}.${i}`,
			value: chunk
		}))
	);
}

test('a feed response that refreshes the session is never publicly cacheable', async ({
	page,
	request
}) => {
	// The feed sends "public, max-age=900", but a refreshed session adds Set-Cookie:
	// the hook's no-store headers must win, or a shared cache could store the cookie.
	await signIn(page, request, freshAddress('feed'));
	await expireSession(page.context());

	const res = await page.request.get('/ksuitf/calendar.ics');
	expect(res.status()).toBe(200);
	expect(res.headersArray().some((h) => h.name.toLowerCase() === 'set-cookie')).toBe(true);
	expect(res.headers()['cache-control']).toContain('no-store');
	expect(res.headers()['cache-control']).not.toContain('public');

	// Without a session there is no cookie, and the feed stays publicly cacheable.
	const anonymous = await request.get('/ksuitf/calendar.ics');
	expect(anonymous.headers()['set-cookie']).toBeUndefined();
	expect(anonymous.headers()['cache-control']).toBe('public, max-age=900');
});
