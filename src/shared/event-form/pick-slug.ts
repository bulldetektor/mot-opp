import { slugify } from './slugify.ts';

const MAX_LENGTH = 60;
const RESERVED: ReadonlySet<string> = new Set(['admin', 'join', 'calendar']);

/** The first free web address for a title: the plain slug, then `-2`, `-3` …; reserved and taken ones skipped. */
export function freeSlug(title: string, taken: ReadonlySet<string>): string {
	const base = slugify(title) || 'mote';
	for (let n = 1; ; n++) {
		const suffix = n === 1 ? '' : `-${n}`;
		const candidate = base.slice(0, MAX_LENGTH - suffix.length).replace(/-+$/, '') + suffix;
		if (!RESERVED.has(candidate) && !taken.has(candidate)) return candidate;
	}
}
