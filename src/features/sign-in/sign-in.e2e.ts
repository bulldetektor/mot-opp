import { expect, test } from '@playwright/test';
import {
	freshAddress,
	latestMailTo,
	mailCountTo,
	hydrated,
	magicLink,
	open,
	pathOf,
	requestLink
} from '#shared/testing/mailpit.ts';
import { turnstileReady } from '#shared/testing/turnstile.ts';

// Needs the local Supabase stack (pnpm db:start && pnpm db:env); see shared/testing/mailpit.ts.

test('signs in with a magic link via the confirmation page, then signs out', async ({
	page,
	request
}) => {
	const email = freshAddress('flow');
	const header = page.getByRole('banner');

	await requestLink(page, email);
	await expect(page.getByRole('heading', { name: 'Sjekk e-posten din' })).toBeVisible();
	expect((await latestMailTo(request, email)).Subject).toBe('Bekreft e-postadressen din på MøtOpp');

	// Opening the link does not sign in (mail scanners open links too).
	const link = await magicLink(request, email);
	await open(page, pathOf(link));
	await expect(page.getByRole('main').getByRole('button', { name: 'Logg inn' })).toBeVisible();
	await expect(header.getByRole('link', { name: 'Logg inn' })).toBeVisible();

	await page.getByRole('main').getByRole('button', { name: 'Logg inn' }).click();
	await expect(page).toHaveURL('/me');
	await hydrated(page);
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Min side');
	await expect(header.getByRole('link', { name: 'Min side' })).toBeVisible();
	await expect(header.getByRole('button', { name: 'Logg ut' })).toBeVisible();

	// The link is single-use.
	await open(page, pathOf(link));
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

	await open(page, pathOf(link));
	await page.getByRole('main').getByRole('button', { name: 'Logg inn' }).click();
	await expect(page.getByRole('heading', { name: 'Lenken er ugyldig eller utløpt' })).toBeVisible();
	await expect(page.getByRole('banner').getByRole('link', { name: 'Logg inn' })).toBeVisible();
});

test('a link pointing elsewhere still lands on /me', async ({ page, request }) => {
	const email = freshAddress('evil');
	await requestLink(page, email);
	const link = await magicLink(request, email);
	link.searchParams.set('next', '//evil.example');

	await open(page, pathOf(link));
	await page.getByRole('main').getByRole('button', { name: 'Logg inn' }).click();
	await expect(page).toHaveURL('/me');
});

for (const next of ['/ksuitf?source=qr&x=1', '/ksuitf?q=a%20b&r=100%25', '/s%C3%B8k']) {
	test(`signing in returns to the page given in next: ${next}`, async ({ page, request }) => {
		const email = freshAddress('next');
		await open(page, `/log-in?next=${encodeURIComponent(next)}`);
		await page.getByLabel('E-postadresse').fill(email);
		await turnstileReady(page);
		await page.getByRole('button', { name: 'Send meg en lenke' }).click();
		await expect(page.getByRole('heading', { name: 'Sjekk e-posten din' })).toBeVisible();

		// "%XX" in next must come back as is, not double-encoded.
		const link = await magicLink(request, email);
		expect(link.searchParams.get('next')).toBe(next);
		await open(page, pathOf(link));
		await page.getByRole('main').getByRole('button', { name: 'Logg inn' }).click();
		await expect(page).toHaveURL(next);
	});
}

test('a request without a Turnstile token is refused and sends no e-mail', async ({
	page,
	request
}) => {
	const email = freshAddress('bot');
	await open(page, '/log-in');
	await page.getByLabel('E-postadresse').fill(email);
	await turnstileReady(page);
	await page.evaluate(() =>
		document.querySelector('input[name="cf-turnstile-response"]')?.remove()
	);
	await page.getByRole('button', { name: 'Send meg en lenke' }).click();

	await expect(
		page.getByText('Vi klarte ikke å bekrefte at du er et menneske. Prøv igjen.')
	).toBeVisible();
	await expect(page.getByRole('heading', { name: 'Sjekk e-posten din' })).toHaveCount(0);

	expect(await mailCountTo(request, email)).toBe(0);
});

test('the form can be resubmitted in place after an error', async ({ page, request }) => {
	const email = freshAddress('retry');
	await open(page, '/log-in');
	await page.getByLabel('E-postadresse').fill('not-an-address');
	await turnstileReady(page);
	await page.getByRole('button', { name: 'Send meg en lenke' }).click();
	await expect(page.getByText('Skriv inn en gyldig e-postadresse.')).toBeVisible();

	// The first token is spent: the widget must have issued a new one.
	await page.getByLabel('E-postadresse').fill(email);
	await turnstileReady(page);
	await page.getByRole('button', { name: 'Send meg en lenke' }).click();
	await expect(page.getByRole('heading', { name: 'Sjekk e-posten din' })).toBeVisible();
	await latestMailTo(request, email);
});

test('the widget works after client-side navigation to /log-in', async ({ page, request }) => {
	const email = freshAddress('clientnav');
	await open(page, '/');
	await page.getByRole('banner').getByRole('link', { name: 'Logg inn' }).click();
	await expect(page).toHaveURL('/log-in');
	await page.getByLabel('E-postadresse').fill(email);
	await turnstileReady(page);
	await page.getByRole('button', { name: 'Send meg en lenke' }).click();
	await expect(page.getByRole('heading', { name: 'Sjekk e-posten din' })).toBeVisible();
	await latestMailTo(request, email);
});

test('a second request within the per-address window is refused', async ({ page }) => {
	const email = freshAddress('twice');
	await requestLink(page, email);
	await expect(page.getByRole('heading', { name: 'Sjekk e-posten din' })).toBeVisible();

	await requestLink(page, email);
	await expect(page.getByText('Vent litt før du ber om en ny lenke.')).toBeVisible();
});

// The known-but-unconfirmed case is intentionally not compared here: sign-up sends a mail,
// so an immediate second request would hit the 60 s per-address limit.
test('the answer does not reveal whether an address is known', async ({ page, request }) => {
	// An existing, confirmed user. Sign-up sends a confirmation e-mail (confirmations are on,
	// as hosted), so confirm it through Auth to get a user that has no pending sign-up.
	const known = freshAddress('known');
	const signUp = await request.post(`${process.env.SUPABASE_URL}/auth/v1/signup`, {
		headers: { apikey: process.env.SUPABASE_PUBLISHABLE_KEY ?? '' },
		data: { email: known, password: `pw-${Math.random()}` }
	});
	expect(signUp.ok()).toBe(true);
	const tokenHash = (await magicLink(request, known)).searchParams.get('token_hash');
	const verify = await request.post(`${process.env.SUPABASE_URL}/auth/v1/verify`, {
		headers: { apikey: process.env.SUPABASE_PUBLISHABLE_KEY ?? '' },
		data: { type: 'email', token_hash: tokenHash }
	});
	expect(verify.ok()).toBe(true);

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

test('log-in page has no horizontal scroll on mobile', async ({ page }) => {
	await page.setViewportSize({ width: 375, height: 800 });
	await page.goto('/log-in');
	const overflow = await page.evaluate(
		() => document.documentElement.scrollWidth - window.innerWidth
	);
	expect(overflow).toBeLessThanOrEqual(0);
});
