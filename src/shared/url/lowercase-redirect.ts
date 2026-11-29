/**
 * Where to redirect a mixed-case URL (slugs are lowercase), or null if no redirect
 * is needed. Always a same-origin path: leading slashes and backslashes are collapsed
 * so "//evil.example" can never become a protocol-relative redirect.
 */
export function lowercaseRedirectTarget(url: URL): string | null {
	const { pathname, search } = url;
	if (pathname === pathname.toLowerCase() || pathname.startsWith('/_app/')) {
		return null;
	}
	const path = '/' + pathname.toLowerCase().replace(/^[/\\]+/, '');
	return path + search;
}
