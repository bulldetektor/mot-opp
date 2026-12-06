const SITEVERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

/**
 * Asks Cloudflare whether a Turnstile token is valid. Any failure (empty token, network
 * error, non-2xx, unreadable answer) counts as "not verified". `fetchFn` is for tests.
 */
export async function verifyTurnstile(
	token: string,
	secret: string,
	remoteIp: string | null,
	fetchFn: typeof fetch = fetch
): Promise<boolean> {
	if (!token) return false;

	const body = new URLSearchParams({ secret, response: token });
	if (remoteIp) body.set('remoteip', remoteIp);

	try {
		const res = await fetchFn(SITEVERIFY_URL, {
			method: 'POST',
			body,
			signal: AbortSignal.timeout(5000)
		});
		if (!res.ok) return false;
		const answer: unknown = await res.json();
		return (
			typeof answer === 'object' &&
			answer !== null &&
			'success' in answer &&
			answer.success === true
		);
	} catch {
		return false;
	}
}
