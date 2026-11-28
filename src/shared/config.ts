/**
 * Validates PUBLIC_SITE_URL and returns its origin without a trailing slash,
 * e.g. "https://motopp.no". The domain is configuration, never hardcoded.
 * Used as the schema for PUBLIC_SITE_URL in src/env.ts.
 */
export function parseSiteUrl(raw: string | undefined): string {
	if (!raw) {
		throw new Error('PUBLIC_SITE_URL is not set');
	}

	let url: URL;
	try {
		url = new URL(raw);
	} catch {
		throw new Error(`PUBLIC_SITE_URL is not a valid URL: "${raw}"`);
	}

	if (url.protocol !== 'http:' && url.protocol !== 'https:') {
		throw new Error(`PUBLIC_SITE_URL must use http or https: "${raw}"`);
	}

	return url.origin;
}
