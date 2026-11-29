/**
 * Validates an http(s) URL environment variable and returns its origin without a
 * trailing slash, e.g. "https://motopp.no". Error messages name the variable.
 */
export function parseOrigin(name: string, raw: string | undefined): string {
	if (!raw) {
		throw new Error(`${name} is not set`);
	}

	let url: URL;
	try {
		url = new URL(raw);
	} catch {
		throw new Error(`${name} is not a valid URL: "${raw}"`);
	}

	if (url.protocol !== 'http:' && url.protocol !== 'https:') {
		throw new Error(`${name} must use http or https: "${raw}"`);
	}

	return url.origin;
}

/** Validates that a required environment variable is set and not blank. */
export function parseRequired(name: string, raw: string | undefined): string {
	if (!raw || raw.trim() === '') {
		throw new Error(`${name} is not set`);
	}
	return raw;
}

/**
 * The site's public origin. The domain is configuration, never hardcoded.
 * Used as the schema for PUBLIC_SITE_URL in src/env.ts.
 */
export function parseSiteUrl(raw: string | undefined): string {
	return parseOrigin('PUBLIC_SITE_URL', raw);
}
