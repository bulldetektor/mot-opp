import type { Page } from '@playwright/test';

/** `YYYY-MM-DD`, `days` from now (the form reads it as an Oslo date). */
export function dateIn(days: number): string {
	return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

/** Fills Dato, Start and Varighet; `duration` is the option value in minutes. */
export async function fillWhen(
	page: Page,
	when: { date: string; start: string; duration?: string }
): Promise<void> {
	await page.getByLabel('Dato').fill(when.date);
	await page.getByLabel('Start').selectOption(when.start);
	await page.getByLabel('Varighet').selectOption(when.duration ?? '120');
}
