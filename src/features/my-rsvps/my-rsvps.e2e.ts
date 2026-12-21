import { expect, test } from '@playwright/test';
import { freshAddress, open, signIn } from '#shared/testing/mailpit.ts';

// Needs the local Supabase stack with seed data. Uses its own meeting, rsvp-me, so it
// never disturbs the exact counts rsvp.e2e.ts asserts on rsvp-mote in parallel.

test('my RSVPs follow signing up and withdrawing', async ({ page, request }) => {
	await signIn(page, request, freshAddress('my-rsvps'));
	await open(page, '/me');
	await expect(page.getByRole('heading', { name: 'Mine påmeldinger' })).toBeVisible();
	await expect(page.getByText('Du er ikke påmeldt noen møter')).toBeVisible();

	await open(page, '/e2e-admin/rsvp-me');
	await page.getByLabel('Navn').fill('Min Side');
	await page.getByRole('button', { name: 'Meld meg på' }).click();
	await expect(page.getByText('Du er påmeldt')).toBeVisible();

	await open(page, '/me');
	await expect(page.getByRole('heading', { name: 'Kommende' })).toBeVisible();
	await expect(page.getByRole('link', { name: 'Mitt RSVP-møte' })).toHaveAttribute(
		'href',
		'/e2e-admin/rsvp-me'
	);
	await expect(page.getByText('Du er ikke påmeldt noen møter')).toHaveCount(0);

	await open(page, '/e2e-admin/rsvp-me');
	await page.getByRole('button', { name: 'Meld meg av' }).click();
	await expect(page.getByRole('button', { name: 'Meld meg på' })).toBeVisible();

	await open(page, '/me');
	await expect(page.getByText('Du er ikke påmeldt noen møter')).toBeVisible();
	await expect(page.getByRole('link', { name: 'Mitt RSVP-møte' })).toHaveCount(0);
});
