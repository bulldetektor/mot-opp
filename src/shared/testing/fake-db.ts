import type { Db } from '#shared/supabase/client.ts';

// A stand-in for the Supabase client in unit tests. Every query chain
// (db.from(t).select(…).eq(…)…) is recorded as one call and resolves to whatever
// `query` returns for it; storage uploads and removals are recorded the same way.

export type Result = { data: unknown; error: unknown };
export type QueryCall = { table: string; ops: { name: string; args: unknown[] }[] };
export type StorageCall = { bucket: string; method: 'upload' | 'remove'; args: unknown[] };

export type RpcCall = { fn: string; args: unknown };

export type FakeDb = {
	db: Db;
	queries: QueryCall[];
	rpcs: RpcCall[];
	storage: StorageCall[];
};

const ok: Result = { data: null, error: null };

function chain(call: QueryCall, query: (call: QueryCall) => Result): unknown {
	const proxy: unknown = new Proxy(
		{},
		{
			get(_, prop) {
				if (prop === 'then') {
					return (resolve: (r: Result) => void, reject: (e: unknown) => void) =>
						Promise.resolve()
							.then(() => query(call))
							.then(resolve, reject);
				}
				return (...args: unknown[]) => {
					call.ops.push({ name: String(prop), args });
					return proxy;
				};
			}
		}
	);
	return proxy;
}

export function fakeDb(
	handlers: {
		query?: (call: QueryCall) => Result;
		upload?: (path: string) => Result;
		remove?: (paths: string[]) => Result;
		rpc?: (fn: string, args: unknown) => Result;
	} = {}
): FakeDb {
	const queries: QueryCall[] = [];
	const storage: StorageCall[] = [];
	const rpcs: RpcCall[] = [];
	const db = {
		rpc(fn: string, args: unknown) {
			rpcs.push({ fn, args });
			return Promise.resolve(handlers.rpc?.(fn, args) ?? { data: [], error: null });
		},
		from(table: string) {
			const call: QueryCall = { table, ops: [] };
			queries.push(call);
			return chain(call, handlers.query ?? (() => ok));
		},
		storage: {
			from(bucket: string) {
				return {
					upload: (...args: unknown[]) => {
						storage.push({ bucket, method: 'upload', args });
						return Promise.resolve(handlers.upload?.(args[0] as string) ?? ok);
					},
					remove: (...args: unknown[]) => {
						storage.push({ bucket, method: 'remove', args });
						return Promise.resolve(handlers.remove?.(args[0] as string[]) ?? ok);
					}
				};
			}
		}
	};
	return { db: db as unknown as Db, queries, storage, rpcs };
}

/** The arguments of the first `name` operation in a recorded query, or undefined. */
export function argsOf(call: QueryCall | undefined, name: string): unknown[] | undefined {
	return call?.ops.find((op) => op.name === name)?.args;
}

/** Whether a recorded query used `name` (e.g. 'insert', 'update', 'delete'). */
export function uses(call: QueryCall, name: string): boolean {
	return call.ops.some((op) => op.name === name);
}
