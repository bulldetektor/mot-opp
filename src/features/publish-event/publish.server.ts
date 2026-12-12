import { eventDbError } from '#shared/event-form/db-errors.ts';
import type { EventFormErrors } from '#shared/event-form/types.ts';
import type { Db } from '#shared/supabase/client.ts';

type Result = { ok: true } | { ok: false; errors: EventFormErrors };

/** A single-column status change. The database trigger sets published_at and refuses what is not allowed. */
async function setStatus(db: Db, id: string, status: 'published' | 'draft'): Promise<Result> {
	const { data, error } = await db.from('events').update({ status }).eq('id', id).select('id');
	if (error) {
		const errors = eventDbError(error);
		if (errors) return { ok: false, errors };
		console.error(`Could not change status: ${error.code ?? ''} ${error.message ?? ''}`);
		throw new Error('Could not change status', { cause: error });
	}
	if (data.length === 0) return { ok: false, errors: { form: 'Møtet finnes ikke lenger.' } };
	return { ok: true };
}

export const publishEvent = (db: Db, id: string) => setStatus(db, id, 'published');
export const unpublishEvent = (db: Db, id: string) => setStatus(db, id, 'draft');
