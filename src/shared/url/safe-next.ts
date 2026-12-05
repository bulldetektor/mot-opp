/**
 * A same-origin path to redirect to after sign-in, or `fallback`. Must start with a
 * single "/" (so no scheme and no protocol-relative "//host"), and contain no
 * backslash (browsers treat "/\host" like "//host") or control characters.
 */
export function safeNextPath(raw: string | null, fallback = '/me'): string {
	if (raw === null || !raw.startsWith('/') || raw.startsWith('//')) return fallback;
	// eslint-disable-next-line no-control-regex
	if (/[\\\u0000-\u001f\u007f]/.test(raw)) return fallback;
	return raw;
}
