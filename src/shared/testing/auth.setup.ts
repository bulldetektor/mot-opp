import { test as setup } from '@playwright/test';
import { organizerState } from './auth-state.ts';
import { signIn } from './mailpit.ts';

// Needs the local Supabase stack with seed data (pnpm db:start && pnpm db:env).
// Signs each seed organizer in through the real magic-link flow, once per run.

const organizers = [
	{ email: 'arrangor@ksuitf.test', state: organizerState.ksuitf },
	{ email: 'arrangor@testforum.test', state: organizerState.testforum },
	{ email: 'arrangor@e2e-admin.test', state: organizerState.e2eAdmin }
];

for (const { email, state } of organizers) {
	setup(`sign in ${email}`, async ({ page, request }) => {
		await signIn(page, request, email);
		await page.context().storageState({ path: state });
	});
}
