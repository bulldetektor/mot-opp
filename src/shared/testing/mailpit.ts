import { expect, type APIRequestContext, type Page } from '@playwright/test';
import { turnstileReady } from './turnstile.ts';

// Helpers for e2e tests: needs the local Supabase stack (pnpm db:start && pnpm db:env),
// whose e-mail goes to Mailpit (MAILPIT_URL in .env). Auth allows one e-mail per
// address per 60 s, so every test must use fresh addresses.

const mailpit = () => {
	const url = process.env.MAILPIT_URL;
	if (!url) throw new Error('MAILPIT_URL is not set: run pnpm db:env');
	return url;
};

export const freshAddress = (label: string) =>
	`${label}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.no`;

/** Number of messages in Mailpit addressed to `email`. */
export async function mailCountTo(request: APIRequestContext, email: string) {
	const res = await request.get(`${mailpit()}/api/v1/search`, {
		params: { query: `to:"${email}"`, limit: 1 }
	});
	expect(res.ok()).toBe(true);
	return ((await res.json()) as { messages: unknown[] }).messages.length;
}

/** Id of the newest message in Mailpit addressed to `email`, or '' when there is none. */
export async function latestMailId(request: APIRequestContext, email: string): Promise<string> {
	const res = await request.get(`${mailpit()}/api/v1/search`, {
		params: { query: `to:"${email}"`, limit: 1 }
	});
	expect(res.ok()).toBe(true);
	const { messages } = (await res.json()) as { messages: { ID: string }[] };
	return messages[0]?.ID ?? '';
}

/**
 * The newest message in Mailpit addressed to `email` (waits for it to arrive). Pass
 * `newerThan` (from latestMailId) for an address that already has mail, so an older
 * message is never taken for the new one.
 */
export async function latestMailTo(request: APIRequestContext, email: string, newerThan = '') {
	type Message = { Subject: string; Text: string };
	let id = '';
	await expect(async () => {
		id = await latestMailId(request, email);
		expect(id).not.toBe('');
		expect(id).not.toBe(newerThan);
	}).toPass({ timeout: 10_000 });
	const res = await request.get(`${mailpit()}/api/v1/message/${id}`);
	expect(res.ok()).toBe(true);
	return (await res.json()) as Message;
}

/** The sign-in link from the newest e-mail to `email`. */
export async function magicLink(
	request: APIRequestContext,
	email: string,
	newerThan = ''
): Promise<URL> {
	const { Text } = await latestMailTo(request, email, newerThan);
	const match = Text.match(/https?:\/\/\S+\/auth\/confirm\?[^\s)]+/);
	if (!match) throw new Error(`No sign-in link in the e-mail:\n${Text}`);
	return new URL(match[0]);
}

/** Waits until the page is hydrated (root layout sets html[data-hydrated]). */
export const hydrated = (page: Page) => expect(page.locator('html[data-hydrated]')).toBeAttached();

/** Navigates and waits for hydration, so a form is safe to fill in right after. */
export async function open(page: Page, url: string) {
	await page.goto(url);
	await hydrated(page);
}

export async function requestLink(page: Page, email: string) {
	await open(page, '/log-in');
	await page.getByLabel('E-postadresse').fill(email);
	await turnstileReady(page);
	await page.getByRole('button', { name: 'Send meg en lenke' }).click();
}

/** Path and query of a confirmation link, so the test addresses the app under test. */
export const pathOf = (url: URL) => url.pathname + url.search;

/**
 * Signs `email` in through the real magic-link flow; ends on /me. Works for addresses
 * that already have mail (the seed organizers), but each address can get only one
 * e-mail per 60 s.
 */
export async function signIn(page: Page, request: APIRequestContext, email: string) {
	const previous = await latestMailId(request, email);
	await requestLink(page, email);
	await open(page, pathOf(await magicLink(request, email, previous)));
	await page.getByRole('main').getByRole('button', { name: 'Logg inn' }).click();
	await expect(page).toHaveURL('/me');
	await hydrated(page);
}
