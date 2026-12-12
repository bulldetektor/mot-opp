const MAX_LENGTH = 60;

/** A URL-safe slug from a title: lowercase ASCII, hyphen-separated, at most 60 characters. */
export function slugify(title: string): string {
	return title
		.toLowerCase()
		.replace(/æ/g, 'ae')
		.replace(/ø/g, 'o')
		.replace(/å/g, 'a')
		.normalize('NFD')
		.replace(/[̀-ͯ]/g, '')
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '')
		.slice(0, MAX_LENGTH)
		.replace(/-+$/, '');
}
