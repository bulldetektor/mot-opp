import { parseSource } from './source';

// Same shape as the forums.slug check.
const SLUG = '[a-z0-9]+(?:-[a-z0-9]+)*';
const SLUG_PATTERN = new RegExp(`^${SLUG}$`);
const CONFIRM_PATH = new RegExp(`^/(${SLUG})/join/confirm(?:\\?source=([^&#]*))?$`);
const SOURCE_PATTERN = /^[a-z0-9-]{1,32}$/;

/** Whether `value` has the shape of a forum slug; guards routes before they build a redirect from a param. */
export const isForumSlug = (value: string): boolean => SLUG_PATTERN.test(value);

/** The page that confirms a join, where the e-mailed link leads. */
export function joinConfirmPath(slug: string, source: string): string {
	return `/${slug}/join/confirm?source=${source}`;
}

/**
 * Reads a `next` value of the form `/{slug}/join/confirm[?source=x]`. Anything else
 * (other paths, other query parameters, an invalid source) is not a join link: null.
 */
export function parseJoinConfirmPath(next: string): { slug: string; source: string } | null {
	const match = CONFIRM_PATH.exec(next);
	if (!match) return null;
	const [, slug, source] = match;
	if (source === undefined) return { slug, source: 'signup' };
	if (!SOURCE_PATTERN.test(source)) return null;
	return { slug, source: parseSource(source) };
}
