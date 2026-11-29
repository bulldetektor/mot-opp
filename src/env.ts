import { defineEnvVars } from '@sveltejs/kit/env';
import { parseOrigin, parseRequired, parseSiteUrl } from '#shared/config.ts';

export const variables = defineEnvVars({
	PUBLIC_SITE_URL: {
		public: true,
		schema: parseSiteUrl,
		description: 'Public origin of the site (no trailing slash), used for absolute links.'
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
