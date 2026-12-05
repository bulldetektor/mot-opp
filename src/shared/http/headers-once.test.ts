import { describe, expect, it } from 'vitest';
import { headersOnce } from './headers-once';

/** Like SvelteKit's event.setHeaders: setting the same header twice throws. */
function strictSetHeaders() {
	const sent: Record<string, string> = {};
	const setHeaders = (headers: Record<string, string>) => {
		for (const [name, value] of Object.entries(headers)) {
			if (name.toLowerCase() in sent) throw new Error(`"${name}" header is already set`);
			sent[name.toLowerCase()] = value;
		}
	};
	return { sent, setHeaders };
}

describe('headersOnce', () => {
	it('sets each header once and keeps the first value, ignoring case', () => {
		const { sent, setHeaders } = strictSetHeaders();
		const set = headersOnce(setHeaders);
		set({ 'Cache-Control': 'private, no-cache, no-store', Pragma: 'no-cache' });
		set({ 'cache-control': 'private, no-store', Expires: '0' });
		expect(sent).toEqual({
			'cache-control': 'private, no-cache, no-store',
			pragma: 'no-cache',
			expires: '0'
		});
	});

	it('does not call setHeaders when every header was already set', () => {
		let calls = 0;
		const set = headersOnce(() => calls++);
		set({ a: '1' });
		set({ A: '2' });
		expect(calls).toBe(1);
	});
});
