/**
 * Where to send the person after follow/unfollow: the forum page or join page they pressed
 * the button on, otherwise the forum page. `slug` must already be validated; the path is built
 * from it, never from the Referer.
 */
export function backPath(referer: string | null, origin: string, slug: string): string {
	const forumPath = `/${slug}`;
	if (!referer) return forumPath;
	try {
		const url = new URL(referer);
		if (url.origin !== origin) return forumPath;
		if (url.pathname === forumPath || url.pathname === `${forumPath}/join`) return url.pathname;
	} catch {
		// Unparseable Referer: fall through.
	}
	return forumPath;
}
