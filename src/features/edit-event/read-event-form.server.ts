import { checkCoverFile } from '#shared/event-form/cover-file.ts';
import { parseEventForm } from '#shared/event-form/parse-event-form.ts';
import type {
	CoverUpload,
	EventFormErrors,
	EventFormMode,
	EventFormValues,
	EventInput
} from '#shared/event-form/types.ts';

const VALUE_KEYS: (keyof EventFormValues)[] = [
	'title',
	'date',
	'start_time',
	'duration',
	'venue_name',
	'venue_address',
	'venue_postal_code',
	'venue_city',
	'directions',
	'map_url',
	'description',
	'cover_alt',
	'remove_cover',
	'attendee_count'
];

/** The posted text fields, to show the form again as it was typed. */
export function postedValues(form: FormData): EventFormValues {
	const values = {} as EventFormValues;
	for (const key of VALUE_KEYS) {
		const value = form.get(key);
		values[key] = typeof value === 'string' ? value : '';
	}
	return values;
}

/**
 * Validates the meeting form and the chosen cover image (by its bytes, not its name).
 * `values` is always returned so a later refusal (e.g. a database error) can show the
 * form again as typed.
 */
export async function readEventForm(
	form: FormData,
	opts: { mode: EventFormMode; now: Date; hasCover: boolean }
): Promise<
	| { ok: true; input: EventInput; cover: CoverUpload | null; values: EventFormValues }
	| { ok: false; errors: EventFormErrors; values: EventFormValues }
> {
	const parsed = parseEventForm(form, opts);
	if (!parsed.ok) return parsed;
	const values = postedValues(form);
	if (!parsed.cover) return { ok: true, input: parsed.input, cover: null, values };
	const check = await checkCoverFile(parsed.cover);
	if (!check.ok) return { ok: false, errors: { cover: check.error }, values };
	return {
		ok: true,
		input: parsed.input,
		cover: { file: parsed.cover, ext: check.ext, contentType: check.contentType },
		values
	};
}
