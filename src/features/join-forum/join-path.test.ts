import { describe, expect, it } from 'vitest';
import { isForumSlug, joinConfirmPath, parseJoinConfirmPath } from './join-path';

describe('parseJoinConfirmPath', () => {
	it('reads slug and source', () => {
		expect(parseJoinConfirmPath('/ksuitf/join/confirm?source=qr')).toEqual({
			slug: 'ksuitf',
			source: 'qr'
		});
	});

	it('defaults a missing source to signup', () => {
		expect(parseJoinConfirmPath('/ksuitf/join/confirm')).toEqual({
			slug: 'ksuitf',
			source: 'signup'
		});
	});

	it.each([
		'/me',
		'/ksuitf/join',
		'/KSUITF/join/confirm',
		'/ksuitf/join/confirm?source=qr&x=1',
		'/ksuitf/join/confirm?x=1',
		'/ksuitf/join/confirm?source=Bad!',
		'/ksuitf/join/confirm?source=',
		'//evil/join/confirm',
		'/ksuitf/join/confirm/extra'
	])('rejects %s', (next) => {
		expect(parseJoinConfirmPath(next)).toBeNull();
	});

	it('round-trips with joinConfirmPath', () => {
		expect(parseJoinConfirmPath(joinConfirmPath('min-gruppe', 'cross-forum'))).toEqual({
			slug: 'min-gruppe',
			source: 'cross-forum'
		});
		expect(joinConfirmPath('ksuitf', 'qr')).toBe('/ksuitf/join/confirm?source=qr');
	});
});

describe('isForumSlug', () => {
	it('accepts slugs', () => {
		for (const v of ['ksuitf', 'a1', 'it-forum', 'a-b-c']) expect(isForumSlug(v)).toBe(true);
	});
	it('rejects anything that could change a redirect target', () => {
		const bad = ['', '\\evil.com', '/evil.com', 'Ksuitf', '-a', 'a-', 'a--b', 'a b', 'a\nb', 'søk'];
		for (const v of bad) expect(isForumSlug(v)).toBe(false);
	});
});
