export const SOURCE_PATTERN = /^[a-z0-9-]{1,32}$/;

/** Where the person came from (a QR code, a link, ...): lowercase, 1-32 of a-z 0-9 -, else `signup`. */
export function parseSource(raw: string | null): string {
	const source = (raw ?? '').toLowerCase();
	return SOURCE_PATTERN.test(source) ? source : 'signup';
}
