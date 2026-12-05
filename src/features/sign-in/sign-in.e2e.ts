import { expect, test } from '@playwright/test';
import {
	freshAddress,
	latestMailTo,
	magicLink,
	pathOf,
	requestLink
} from '#shared/testing/mailpit.ts';

// Needs the local Supabase stack (pnpm db:start && pnpm db:env); see shared/testing/mailpit.ts.

test('signs in with a magic link via the confirmation page, then signs out', async ({
	page,
	request
}) => {
	const email = freshAddress('flow');
	const header = page.getByRole('banner');

	await requestLink(page, email);
	await expect(page.getByRole('heading', { name: 'Sjekk e-posten din' })).toBeVisible();
	expect((await latestMailTo(request, email)).Subject).toBe('Logg inn på MøtOpp');

	// Opening the link does not sign in (mail scanners open links too).
	const link = await magicLink(request, email);
	await page.goto(pathOf(link));
	await expect(page.getByRole('main').getByRole('button', { name: 'Logg inn' })).toBeVisible();
	await expect(header.getByRole('link', { name: 'Logg inn' })).toBeVisible();

	await page.getByRole('main').getByRole('button', { name: 'Logg inn' }).click();
	await expect(page).toHaveURL('/me');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Min side');
	await expect(header.getByRole('link', { name: 'Min side' })).toBeVisible();
	await expect(header.getByRole('button', { name: 'Logg ut' })).toBeVisible();

	// The link is single-use.
	await page.goto(pathOf(link));
	await page.getByRole('main').getByRole('button', { name: 'Logg inn' }).click();
	await expect(page.getByRole('heading', { name: 'Lenken er ugyldig eller utløpt' })).toBeVisible();
	await expect(page.getByRole('link', { name: 'Send meg en ny lenke' })).toHaveAttribute(
		'href',
		'/log-in'
	);

	await header.getByRole('button', { name: 'Logg ut' }).click();
	await expect(page).toHaveURL('/');
	await expect(header.getByRole('link', { name: 'Logg inn' })).toBeVisible();
	await expect(header.getByRole('button', { name: 'Logg ut' })).toHaveCount(0);

	await page.goto('/me');
	await expect(page).toHaveURL('/log-in?next=%2Fme');
});

test('a tampered link is invalid', async ({ page, request }) => {
	const email = freshAddress('tampered');
	await requestLink(page, email);
	const link = await magicLink(request, email);
	link.searchParams.set('token_hash', `${link.searchParams.get('token_hash')}00`);

	await page.goto(pathOf(link));
	await page.getByRole('main').getByRole('button', { name: 'Logg inn' }).click();
	await expect(page.getByRole('heading', { name: 'Lenken er ugyldig eller utløpt' })).toBeVisible();
	await expect(page.getByRole('banner').getByRole('link', { name: 'Logg inn' })).toBeVisible();
});

test('a link pointing elsewhere still lands on /me', async ({ page, request }) => {
	const email = freshAddress('evil');
	await requestLink(page, email);
	const link = await magicLink(request, email);
	link.searchParams.set('next', '//evil.example');

	await page.goto(pathOf(link));
	await page.getByRole('main').getByRole('button', { name: 'Logg inn' }).click();
	await expect(page).toHaveURL('/me');
});

test('signing in returns to the page given in next', async ({ page, request }) => {
	const email = freshAddress('next');
	await page.goto('/log-in?next=%2Fksuitf%3Fsource%3Dqr%26x%3D1');
	await page.getByLabel('E-postadresse').fill(email);
	await page.getByRole('button', { name: 'Send meg en lenke' }).click();
	await expect(page.getByRole('heading', { name: 'Sjekk e-posten din' })).toBeVisible();

	await page.goto(pathOf(await magicLink(request, email)));
	await page.getByRole('main').getByRole('button', { name: 'Logg inn' }).click();
	await expect(page).toHaveURL('/ksuitf?source=qr&x=1');
});

test('a second request within the per-address window is refused', async ({ page }) => {
	const email = freshAddress('twice');
	await requestLink(page, email);
	await expect(page.getByRole('heading', { name: 'Sjekk e-posten din' })).toBeVisible();

	await requestLink(page, email);
	await expect(page.getByText('Vent litt før du ber om en ny lenke.')).toBeVisible();
});

test('the answer does not reveal whether an address is known', async ({ page, request }) => {
	// An existing user without a recent e-mail (autoconfirmed sign-up sends none).
	const known = freshAddress('known');
	const signUp = await request.post(`${process.env.SUPABASE_URL}/auth/v1/signup`, {
		headers: { apikey: process.env.SUPABASE_PUBLISHABLE_KEY ?? '' },
		data: { email: known, password: `pw-${Math.random()}` }
	});
	expect(signUp.ok()).toBe(true);

	await requestLink(page, known);
	await expect(page.getByRole('heading', { name: 'Sjekk e-posten din' })).toBeVisible();
	const knownText = await page.getByRole('main').innerText();

	await requestLink(page, freshAddress('unknown'));
	await expect(page.getByRole('heading', { name: 'Sjekk e-posten din' })).toBeVisible();
	expect(await page.getByRole('main').innerText()).toBe(knownText);
});

test('the e-mail link always goes to our confirmation page with the real token first', async ({
	request
}) => {
	// Anyone can call the Auth API with the publishable key and choose redirect_to.
	const redirects = [
		'https://evil.example/auth/confirm?next=/me',
		'http://localhost:4173/me',
		'http://localhost:4173/auth/confirm?next=/me&token_hash=attacker'
	];
	for (const redirectTo of redirects) {
		const email = freshAddress('redirect');
		const res = await request.post(`${process.env.SUPABASE_URL}/auth/v1/otp`, {
			headers: { apikey: process.env.SUPABASE_PUBLISHABLE_KEY ?? '' },
			params: { redirect_to: redirectTo },
			data: { email, create_user: true }
		});
		expect(res.ok()).toBe(true);
		const link = await magicLink(request, email);
		expect(link.origin + link.pathname, redirectTo).toBe('http://localhost:4173/auth/confirm');
		expect(link.searchParams.getAll('token_hash'), redirectTo).toHaveLength(1);
		expect(link.searchParams.get('token_hash'), redirectTo).not.toBe('attacker');
	}
});

test('/me sends signed-out visitors to the log-in page', async ({ request }) => {
	const res = await request.get('/me', { maxRedirects: 0 });
	expect(res.status()).toBe(303);
	expect(res.headers()['location']).toBe('/log-in?next=%2Fme');
});

test('log-in page has no horizontal scroll on mobile', async ({ page }) => {
	await page.setViewportSize({ width: 375, height: 800 });
	await page.goto('/log-in');
	const overflow = await page.evaluate(
		() => document.documentElement.scrollWidth - window.innerWidth
	);
	expect(overflow).toBeLessThanOrEqual(0);
});
