/**
 * Wraps SvelteKit's `setHeaders` so each header is set at most once per request; a
 * repeat is skipped instead of throwing. Hand the same wrapper to everything that sets
 * headers in a request (the session client and loads), so whoever comes first wins.
 * Use it only for headers where any writer's value is acceptable, such as no-store
 * cache headers.
 */
export function headersOnce(
	setHeaders: (headers: Record<string, string>) => void
): (headers: Record<string, string>) => void {
	const sent = new Set<string>();
	return (headers) => {
		const fresh = Object.entries(headers).filter(([name]) => !sent.has(name.toLowerCase()));
		if (fresh.length === 0) return;
		for (const [name] of fresh) sent.add(name.toLowerCase());
		setHeaders(Object.fromEntries(fresh));
	};
}
