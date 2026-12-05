import { expect, type Page } from '@playwright/test';

/** Waits until the Turnstile widget has issued a token (the form may then be submitted). */
export const turnstileReady = (page: Page) =>
	expect(page.locator('input[name="cf-turnstile-response"]')).not.toHaveValue('', {
		timeout: 15_000
	});
