// Signed-in browser sessions of the seed organizers, written once per e2e run by
// auth.setup.ts (git-ignored). Each seed address can get only one sign-in e-mail per
// 60 s, so organizer tests reuse these instead of signing in themselves.
export const organizerState = {
	ksuitf: 'playwright/.auth/organizer-ksuitf.json',
	testforum: 'playwright/.auth/organizer-testforum.json',
	/** Organizer of the e2e-admin forum, where the admin tests create and publish meetings. */
	e2eAdmin: 'playwright/.auth/organizer-e2e-admin.json'
} as const;
