import { defineEnvVars } from '@sveltejs/kit/env';
import { parseSiteUrl } from '#shared/config.ts';

export const variables = defineEnvVars({
	PUBLIC_SITE_URL: {
		public: true,
		schema: parseSiteUrl,
		description: 'Public origin of the site (no trailing slash), used for absolute links.'
	}
});
