import { expect, test } from '@playwright/test';
import { freshAddress, open, signIn } from '#shared/testing/mailpit.ts';

// Needs the local Supabase stack (pnpm db:start && pnpm db:env); see shared/testing/mailpit.ts.

test('a signed-in person follows and unfollows from the forum page', async ({ page, request }) => {
	await signIn(page, request, freshAddress('follow'));
	await open(page, '/testforum');

	await page.getByRole('button', { name: 'Følg Testforum' }).click();
	await expect(page.getByText('Du følger Testforum')).toBeVisible();
	await expect(page).toHaveURL('/testforum');

	await page.getByRole('button', { name: 'Slutt å følge' }).click();
	await expect(page.getByRole('button', { name: 'Følg Testforum' })).toBeVisible();
	await expect(page).toHaveURL('/testforum');
});

test('the join page shows the follow button to a signed-in person', async ({ page, request }) => {
	await signIn(page, request, freshAddress('followjoin'));
	await open(page, '/testforum/join');
	await page.getByRole('button', { name: 'Følg Testforum' }).click();
	await expect(page.getByText('Du følger Testforum')).toBeVisible();
	await expect(page).toHaveURL('/testforum/join');
});

test('the /me switches follow and unfollow, and skip inactive forums', async ({
	page,
	request
}) => {
	await signIn(page, request, freshAddress('switches'));

	const testforum = page.getByRole('switch', { name: 'Testforum' });
	await expect(testforum).toHaveText('Følger ikke');
	await expect(page.getByRole('switch', { name: 'Arkivert' })).toHaveCount(0);

	await testforum.click();
	await expect(testforum).toHaveText('Følger');
	await expect(testforum).toHaveAttribute('aria-checked', 'true');

	await open(page, '/testforum');
	await expect(page.getByText('Du følger Testforum')).toBeVisible();

	await open(page, '/me');
	await page.getByRole('switch', { name: 'Testforum' }).click();
	await expect(page.getByRole('switch', { name: 'Testforum' })).toHaveText('Følger ikke');
});

test('a signed-out POST to follow goes to log-in', async ({ request, baseURL }) => {
	const res = await request.post('/testforum/join?/follow', {
		maxRedirects: 0,
		headers: { origin: new URL(baseURL!).origin, accept: 'text/html' },
		form: { source: 'signup' }
	});
	expect(res.status()).toBe(303);
	expect(res.headers()['location']).toBe('/log-in?next=%2Ftestforum');
});
