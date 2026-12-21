import type { Db } from '#shared/supabase/client.ts';
import { formText } from '#shared/forms/form-text.ts';
import type { RsvpResult } from './types';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const messages: Record<string, string> = {
	closed: 'Påmeldingen er stengt.',
	name_required: 'Skriv inn navnet ditt.',
	invalid_name: 'Navnet kan ha maks 100 tegn.'
};

async function callRsvp(
	db: Db,
	form: FormData,
	args: { going: true; name: string | undefined } | { going: false }
): Promise<RsvpResult> {
	const eventId = formText(form, 'event_id');
	if (!UUID.test(eventId)) return { ok: false, message: 'Fant ikke møtet.', notFound: true };

	const { data, error } = await db.rpc('rsvp', {
		p_event_id: eventId,
		p_going: args.going,
		p_anonymous: formText(form, 'anonymous') === 'on',
		...(args.going ? { p_name: args.name } : {})
	});
	if (error) {
		throw new Error(`Could not save RSVP: ${error.code} ${error.message}`, { cause: error });
	}
	if (data === 'ok') return { ok: true };
	const message = messages[data];
	if (message) return { ok: false, message };
	if (data === 'not_found') return { ok: false, message: 'Fant ikke møtet.', notFound: true };
	throw new Error(`Unexpected RSVP status: ${data}`);
}

/** Signs the user up (or changes their anonymity). `name` is only needed while the profile has none. */
export function submitRsvp(db: Db, form: FormData): Promise<RsvpResult> {
	return callRsvp(db, form, { going: true, name: formText(form, 'name').trim() || undefined });
}

/** Withdraws the user's sign-up. */
export function withdrawRsvp(db: Db, form: FormData): Promise<RsvpResult> {
	return callRsvp(db, form, { going: false });
}
