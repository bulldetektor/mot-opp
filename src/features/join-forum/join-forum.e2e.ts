import { expect, test, type Page } from '@playwright/test';
import {
	freshAddress,
	hydrated,
	latestMailTo,
	magicLink,
	mailCountTo,
	open,
	pathOf,
	signIn
} from '#shared/testing/mailpit.ts';
import { turnstileReady } from '#shared/testing/turnstile.ts';

// Needs the local Supabase stack with seed data (pnpm db:start && pnpm db:env).

// The tests are independent (fresh addresses), so they spread over the workers. The slow
// one goes first so its 61 s wait overlaps the rest of the run.
test.describe.configure({ mode: 'parallel' });

test('a known address keeps its name when someone else joins with it', async ({
	page,
	request
}) => {
	test.setTimeout(150_000);
	const email = freshAddress('knownjoin');
	await signIn(page, request, email);
	await page.getByLabel('Navn').fill('Ola');
	await page.getByRole('button', { name: 'Lagre' }).click();
	await expect(page.getByText('Lagret.')).toBeVisible();
	await page.getByRole('banner').getByRole('button', { name: 'Logg ut' }).click();
	await expect(page).toHaveURL('/');

	// Auth sends one e-mail per address per 60 s.
	await page.waitForTimeout(61_000);
	await submitJoin(page, 'ksuitf', 'KSU IT-Forum', email, 'Noen Andre');

	await open(page, pathOf(await magicLink(request, email)));
	await page.getByRole('main').getByRole('button', { name: 'Bekreft' }).click();
	await expect(page).toHaveURL('/ksuitf/join/confirmed');
	await expect(page.getByText('Navnet ditt er Ola.')).toBeVisible();

	await open(page, '/me');
	await expect(page.getByLabel('Navn')).toHaveValue('Ola');
});

test('the join page shows the form with consent text naming the forum', async ({ page }) => {
	await open(page, '/ksuitf/join?source=qr');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Bli med i KSU IT-Forum');
	await expect(page.getByLabel('E-post', { exact: true })).toBeVisible();
	await expect(page.getByLabel('Navn', { exact: true })).toBeVisible();
	await expect(page.getByLabel('Ja, jeg vil få e-post om møter i KSU IT-Forum.')).toBeVisible();
});

test('submitting without consent shows an error and sends no e-mail', async ({ page, request }) => {
	const email = freshAddress('noconsent');
	await open(page, '/ksuitf/join');
	await page.getByLabel('E-post', { exact: true }).fill(email);
	await page.getByLabel('Navn', { exact: true }).fill('Ola Nordmann');
	await turnstileReady(page);
	await page.getByRole('button', { name: 'Bli med' }).click();

	await expect(page.getByText('Du må samtykke for å bli med.')).toBeVisible();
	await expect(page.getByLabel('Navn', { exact: true })).toHaveValue('Ola Nordmann');
	expect(await mailCountTo(request, email)).toBe(0);
});

test('a valid submit sends one e-mail whose link leads on to the confirm page', async ({
	page,
	request
}) => {
	const email = freshAddress('join');
	await open(page, '/ksuitf/join?source=qr');
	await page.getByLabel('E-post', { exact: true }).fill(email);
	await page.getByLabel('Navn', { exact: true }).fill('Ola Nordmann');
	await page.getByLabel('Ja, jeg vil få e-post om møter i KSU IT-Forum.').check();
	await turnstileReady(page);
	await page.getByRole('button', { name: 'Bli med' }).click();

	await expect(
		page.getByText('Sjekk e-posten din. Vi har sendt deg en lenke for å bekrefte.')
	).toBeVisible();
	expect((await latestMailTo(request, email)).Subject).toBe('Bekreft e-postadressen din på MøtOpp');
	expect(await mailCountTo(request, email)).toBe(1);
	const link = await magicLink(request, email);
	expect(link.searchParams.get('next')).toBe('/ksuitf/join/confirm?source=qr');
});

test('the forum page shows the join form to signed-out visitors', async ({ page }) => {
	await open(page, '/ksuitf');
	await expect(page.getByRole('button', { name: 'Bli med' })).toBeVisible();
	await expect(page.getByLabel('Ja, jeg vil få e-post om møter i KSU IT-Forum.')).toBeVisible();
});

test('the form on the forum page itself sends a link that leads to the confirm page', async ({
	page,
	request
}) => {
	const email = freshAddress('forumpage');
	await open(page, '/ksuitf');
	await page.getByLabel('E-post', { exact: true }).fill(email);
	await page.getByLabel('Navn', { exact: true }).fill('Ola Nordmann');
	await page.getByLabel('Ja, jeg vil få e-post om møter i KSU IT-Forum.').check();
	await turnstileReady(page);
	await page.getByRole('button', { name: 'Bli med' }).click();

	await expect(page).toHaveURL('/ksuitf');
	await expect(
		page.getByText('Sjekk e-posten din. Vi har sendt deg en lenke for å bekrefte.')
	).toBeVisible();
	const link = await magicLink(request, email);
	expect(link.searchParams.get('next')).toBe('/ksuitf/join/confirm?source=signup');
});

test('an inactive forum cannot be joined', async ({ page }) => {
	const res = await page.goto('/arkivert/join');
	expect(res?.status()).toBe(404);
});

/** Fills and sends the join form for `slug`, then waits for the «Sjekk e-posten» answer. */
async function submitJoin(
	page: Page,
	slug: string,
	forumName: string,
	email: string,
	name: string,
	source = ''
) {
	await open(page, `/${slug}/join${source}`);
	await page.getByLabel('E-post', { exact: true }).fill(email);
	await page.getByLabel('Navn', { exact: true }).fill(name);
	await page.getByLabel(`Ja, jeg vil få e-post om møter i ${forumName}.`).check();
	await turnstileReady(page);
	await page.getByRole('button', { name: 'Bli med' }).click();
	await expect(
		page.getByText('Sjekk e-posten din. Vi har sendt deg en lenke for å bekrefte.')
	).toBeVisible();
}

test('one press confirms, signs in and subscribes; other forums can be followed', async ({
	page,
	request
}) => {
	const email = freshAddress('newjoin');
	await submitJoin(page, 'ksuitf', 'KSU IT-Forum', email, 'Kari Ny', '?source=qr');

	// Opening the link changes nothing: still signed out, not a member.
	await open(page, pathOf(await magicLink(request, email)));
	await expect(page.getByRole('heading', { level: 1 })).toHaveText(
		'Bekreft medlemskap i KSU IT-Forum'
	);
	await expect(
		page.getByText('Når du trykker Bekreft, blir du med i KSU IT-Forum og får e-post om møter der.')
	).toBeVisible();
	const confirmedRes = await page.request.get('/ksuitf/join/confirmed', { maxRedirects: 0 });
	expect(confirmedRes.headers()['location']).toContain('/log-in');
	const meRes = await page.request.get('/me', { maxRedirects: 0 });
	expect(meRes.status()).toBe(303);
	expect(meRes.headers()['location']).toContain('/log-in');

	await page.getByRole('main').getByRole('button', { name: 'Bekreft' }).click();
	await expect(page).toHaveURL('/ksuitf/join/confirmed');
	await hydrated(page);
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Du er med i KSU IT-Forum!');
	await expect(page.getByText('Navnet ditt er Kari Ny.')).toBeVisible();
	await expect(page.getByRole('link', { name: 'Endre' })).toHaveAttribute('href', '/me');

	await expect(page.getByRole('group', { name: 'Andre forum på MøtOpp' })).toBeVisible();
	await page.getByLabel('Testforum').check();
	await page.getByRole('button', { name: 'Følg valgte' }).click();
	await expect(page.getByText('Du følger nå også Testforum.')).toBeVisible();

	await open(page, '/me');
	await expect(page.getByLabel('Navn')).toHaveValue('Kari Ny');
});

test('a link edited to an inactive forum just signs in', async ({ page, request }) => {
	const email = freshAddress('archived');
	await submitJoin(page, 'ksuitf', 'KSU IT-Forum', email, 'Kari Ny');
	const link = await magicLink(request, email);
	const edited = new URL(link);
	edited.searchParams.set('next', '/arkivert/join/confirm');

	await open(page, pathOf(edited));
	await page.getByRole('main').getByRole('button', { name: 'Logg inn' }).click();
	await expect(page).toHaveURL('/me');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Min side');
});

test('a backslash in the forum segment never becomes a redirect target', async ({
	page,
	request
}) => {
	const confirm = await request.get('/%5Cevil.example/join/confirm', { maxRedirects: 0 });
	expect(confirm.status()).toBe(404);
	expect(confirm.headers()['location']).toBeUndefined();

	await signIn(page, request, freshAddress('backslash'));
	const confirmed = await page.request.get('/%5Cevil.example/join/confirmed', {
		maxRedirects: 0
	});
	expect(confirmed.status()).toBe(404);
	expect(confirmed.headers()['location']).toBeUndefined();
});

test('a join link confirmed without the join field only signs in', async ({
	page,
	request,
	baseURL
}) => {
	const email = freshAddress('noflag');
	await submitJoin(page, 'ksuitf', 'KSU IT-Forum', email, 'Kari Ny');
	const link = await magicLink(request, email);

	// The page did not promise a membership (e.g. the forum lookup failed): no subscribing.
	const res = await page.request.post('/auth/confirm', {
		maxRedirects: 0,
		headers: { origin: new URL(baseURL!).origin, accept: 'text/html' },
		form: { token_hash: link.searchParams.get('token_hash')!, next: link.searchParams.get('next')! }
	});
	expect(res.status()).toBe(303);
	expect(res.headers()['location']).toBe('/me');

	await open(page, '/ksuitf');
	await expect(page.getByText('Du følger KSU IT-Forum')).toHaveCount(0);
});
