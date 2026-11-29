/**
 * Where to redirect a mixed-case URL (slugs are lowercase), or null if no redirect
 * is needed. Always a same-origin path: leading slashes and backslashes are collapsed
 * so "//evil.example" can never become a protocol-relative redirect.
 *
 * Percent-escapes are normalised to uppercase hex and never lowercased: Workers
 * deliver escapes in uppercase, so lowercasing "%C3%B8" (ø) would redirect forever.
 */
export function lowercaseRedirectTarget(url: URL): string | null {
	const { pathname, search } = url;
	if (pathname.startsWith('/_app/')) return null;

	const lower = pathname.replace(/%[0-9a-f]{2}|[^%]+|%/gi, (part) =>
		part.startsWith('%') ? part.toUpperCase() : part.toLowerCase()
	);
	if (lower === pathname) return null;

	const path = '/' + lower.replace(/^[/\\]+/, '');
	return path + search;
}
