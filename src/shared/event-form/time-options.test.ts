import { describe, expect, it } from 'vitest';
import { durationOptions, startTimeOptions } from './time-options';

describe('startTimeOptions', () => {
	it('lists the 96 quarter hours in 24-hour text', () => {
		const options = startTimeOptions();
		expect(options).toHaveLength(96);
		expect(options[0]).toBe('00:00');
		expect(options[95]).toBe('23:45');
		expect(options.some((o) => /AM|PM/i.test(o))).toBe(false);
	});

	it('inserts a stored odd time in order', () => {
		const options = startTimeOptions('18:10');
		expect(options).toHaveLength(97);
		expect(options.indexOf('18:10')).toBe(options.indexOf('18:00') + 1);
		expect(options.indexOf('18:15')).toBe(options.indexOf('18:10') + 1);
	});

	it('does not repeat a time that is already listed', () => {
		expect(startTimeOptions('18:15')).toHaveLength(96);
	});
});

describe('durationOptions', () => {
	it('lists 30 minutes to 8 hours in half hours', () => {
		const options = durationOptions();
		expect(options).toHaveLength(16);
		expect(options.map((o) => o.label).slice(0, 4)).toEqual([
			'30 min',
			'1 time',
			'1,5 timer',
			'2 timer'
		]);
		expect(options.at(-1)).toEqual({ value: '480', label: '8 timer' });
		expect(options[0].value).toBe('30');
	});

	it('inserts a stored odd length in order', () => {
		const options = durationOptions(200);
		const index = options.findIndex((o) => o.value === '200');
		expect(options[index]).toEqual({ value: '200', label: '3 t 20 min' });
		expect(options[index - 1].value).toBe('180');
		expect(options[index + 1].value).toBe('210');
	});

	it('shows a very long stored meeting as hours', () => {
		expect(durationOptions(1560).at(-1)).toEqual({ value: '1560', label: '26 timer' });
	});
});
