import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { isoToOsloLocal } from '#shared/format/oslo-time.ts';
import { organizerState } from '#shared/testing/auth-state.ts';
import { fillWhen } from '#shared/testing/event-form.ts';
import { open } from '#shared/testing/mailpit.ts';

// Needs the local Supabase stack with seed data (pnpm db:start && pnpm db:env). The
// organizer session comes from the setup project (auth.setup.ts).
// The historical meeting is deleted again. The ordinary meeting in the turnout test is
// published and cannot be deleted; it has a unique title (so address) per run.

/** Oslo date and quarter-hour start `hours` from now, as the form's fields take them. */
function whenAt(hours: number): { date: string; start: string } {
	const local = isoToOsloLocal(new Date(Date.now() + hours * 60 * 60 * 1000).toISOString());
	const [hour, minute] = [local.slice(11, 13), Number(local.slice(14, 16))];
	return {
		date: local.slice(0, 10),
		start: `${hour}:${String(minute - (minute % 15)).padStart(2, '0')}`
	};
}

test.describe('past meetings and turnout', () => {
	test.describe.configure({ mode: 'serial' });

	let context: BrowserContext;
	let page: Page;
	const stamp = Date.now();
	const pastTitle = `Tidligere testmøte ${stamp}`;
	const turnoutTitle = `Oppmøtemøte ${stamp}`;
	let pastEditUrl = '';

	test.beforeAll(async ({ browser }) => {
		context = await browser.newContext({ storageState: organizerState.e2eAdmin });
		page = await context.newPage();
	});

	test.afterAll(async () => {
		await context.close();
	});

	async function fillBasics(title: string, when: { date: string; start: string }) {
		await page.getByLabel('Tittel').fill(title);
		await fillWhen(page, when);
		await page.getByLabel('Lokasjon').fill('Testlokalet');
		const editor = page.getByRole('textbox', { name: 'Beskrivelse', exact: true });
		await editor.click();
		await page.keyboard.type('Beskrivelse');
	}

	test('registers a past meeting; it is listed with its turnout', async () => {
		await open(page, '/admin/e2e-admin/events/new?past');
		await expect(page.getByRole('heading', { name: 'Registrer tidligere møte' })).toBeVisible();
		await expect(
			page.getByText('Møtet publiseres med en gang og sender ingen e-post.')
		).toBeVisible();

		await fillBasics(pastTitle, { date: '2024-03-14', start: '18:00' });
		await page.getByLabel('Antall deltakere').fill('41');
		await page.getByRole('button', { name: 'Lagre', exact: true }).click();
		await expect(page).toHaveURL(/\/admin\/e2e-admin\/events\/[0-9a-f-]{36}$/);
		pastEditUrl = new URL(page.url()).pathname;

		await open(page, '/e2e-admin');
		const past = page.getByRole('region', { name: 'Tidligere møter' });
		const row = past.getByRole('listitem').filter({ hasText: pastTitle });
		await expect(row).toHaveCount(1);
		await expect(row.getByText('41 deltakere')).toBeVisible();
	});

	test('a start in the future is refused', async () => {
		await open(page, '/admin/e2e-admin/events/new?past');
		await fillBasics('Fremtidig', whenAt(48));
		await page.getByLabel('Antall deltakere').fill('3');
		await page.getByRole('button', { name: 'Lagre', exact: true }).click();
		await expect(page.getByText('Et tidligere møte må ha startet.')).toBeVisible();
	});

	test('deletes the past meeting', async () => {
		await open(page, pastEditUrl);
		page.once('dialog', (dialog) => dialog.accept());
		await page.getByRole('button', { name: 'Slett møtet' }).click();
		await expect(page).toHaveURL(/\/admin\/e2e-admin$/);
		await open(page, '/e2e-admin');
		await expect(page.getByText(pastTitle)).toHaveCount(0);
	});

	test('turnout on an ordinary meeting shows on its page', async () => {
		await open(page, '/admin/e2e-admin/events/new');
		await fillBasics(turnoutTitle, whenAt(-2));
		await page.getByRole('button', { name: 'Lagre utkast' }).click();
		await expect(page).toHaveURL(/\/admin\/e2e-admin\/events\/[0-9a-f-]{36}$/);
		const editUrl = new URL(page.url()).pathname;
		await page.getByRole('button', { name: 'Publiser' }).click();
		await expect(page.getByText(/Publisert\. Møtet vises nå på/)).toBeVisible();

		await page.getByLabel('Faktisk oppmøte').fill('23');
		await page.getByRole('button', { name: 'Lagre', exact: true }).click();
		await expect(page.getByRole('status').filter({ hasText: 'Lagret' })).toBeVisible();

		await page.getByRole('link', { name: /localhost.*\/e2e-admin\// }).click();
		await expect(page.getByText('23 deltakere')).toBeVisible();

		// Back to a draft, so the meeting does not linger in the public lists.
		await open(page, editUrl);
		await page.getByRole('button', { name: 'Gjør om til utkast' }).click();
		await expect(page.getByText('Møtet er nå et utkast.')).toBeVisible();
	});
});
