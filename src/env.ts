import { defineEnvVars } from '@sveltejs/kit/env';
import { parseOrigin, parseRequired, parseSiteUrl } from '#shared/config.ts';

export const variables = defineEnvVars({
	PUBLIC_SITE_URL: {
		public: true,
		schema: parseSiteUrl,
		description: 'Public origin of the site (no trailing slash), used for absolute links.'
	},
	PUBLIC_TURNSTILE_SITE_KEY: {
		public: true,
		schema: (value) => parseRequired('PUBLIC_TURNSTILE_SITE_KEY', value),
		description: 'Cloudflare Turnstile site key (public).'
	},
	TURNSTILE_SECRET_KEY: {
		schema: (value) => parseRequired('TURNSTILE_SECRET_KEY', value),
		description: 'Cloudflare Turnstile secret key (server-only; a Worker secret in production).'
	},
	SUPABASE_URL: {
		schema: (value) => parseOrigin('SUPABASE_URL', value),
		description: 'Supabase project URL (server-only).'
	},
	SUPABASE_PUBLISHABLE_KEY: {
		schema: (value) => parseRequired('SUPABASE_PUBLISHABLE_KEY', value),
		description: 'Supabase publishable key (server-only; RLS applies).'
	}
});
