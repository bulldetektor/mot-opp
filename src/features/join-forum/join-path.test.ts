import { describe, expect, it } from 'vitest';
import { joinConfirmPath, parseJoinConfirmPath } from './join-path';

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
