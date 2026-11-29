import { describe, expect, it } from 'vitest';
import { createDbClient } from './client';

describe('createDbClient', () => {
	it('creates a query client without touching the network', () => {
		const db = createDbClient('http://127.0.0.1:55321', 'sb_publishable_test');
		expect(typeof db.from).toBe('function');
	});
});
