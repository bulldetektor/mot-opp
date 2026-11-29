import { describe, expect, it } from 'vitest';
import { createDbClient } from './client';

describe('createDbClient', () => {
	it('creates a query client without touching the network', () => {
		const db = createDbClient('http://127.0.0.1:55321', 'sb_publishable_test');
		expect(typeof db.from).toBe('function');
	});

	it('gives up quickly when the database is unreachable', { timeout: 20_000 }, async () => {
		// Port 9 (discard) refuses connections. Without limits, supabase-js retries
		// with backoff and every page would hang for ~15 s before the error page.
		const db = createDbClient('http://127.0.0.1:9', 'sb_publishable_test');
		const started = Date.now();
		const { error } = await db.from('forums').select('slug');
		expect(error).not.toBeNull();
		expect(Date.now() - started).toBeLessThan(3_000);
	});
});
