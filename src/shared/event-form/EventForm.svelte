<script lang="ts">
	import { enhance } from '$app/forms';
	import type { Snippet } from 'svelte';
	import { untrack } from 'svelte';
	import { osloLocalToIso } from '#shared/format/oslo-time.ts';
	import CoverField from './CoverField.svelte';
	import RichTextEditor from './RichTextEditor.svelte';
	import { slugify } from './slugify';
	import type { EventFormErrors, EventFormMode, EventFormValues } from './types';

	// The meeting form for new and existing meetings. The action buttons come from the
	// page (`children`), so each page decides which actions it offers.

	let {
		mode,
		values,
		errors,
		slugLocked,
		coverUrl,
		children
	}: {
		mode: EventFormMode;
		values: EventFormValues;
		errors: EventFormErrors;
		slugLocked: boolean;
		coverUrl: string | null;
		children?: Snippet;
	} = $props();

	const field = 'w-full rounded-card border border-line bg-surface px-4 py-3 text-ink';

	const initial = untrack(() => values);
	let title = $state(initial.title);
	let slug = $state(initial.slug);
	let startsAt = $state(initial.starts_at);
	// The slug follows the title until it is typed by hand (or locked).
	let slugEdited = $state(initial.slug !== '' && initial.slug !== slugify(initial.title));

	function titleInput() {
		if (!slugLocked && !slugEdited) slug = slugify(title);
	}

	function slugInput() {
		slugEdited = slug !== '';
	}

	const started = $derived.by(() => {
		const iso = osloLocalToIso(startsAt);
		return iso !== null && new Date(iso) <= new Date();
	});
	const showAttendance = $derived(
		mode === 'past' || started || values.attendee_count !== '' || !!errors.attendeeCount
	);

	const invalid = (key: keyof EventFormErrors) => (errors[key] ? 'true' : undefined);
	const describedBy = (key: keyof EventFormErrors, id: string, hint?: string) =>
		[hint, errors[key] ? `${id}-error` : undefined].filter(Boolean).join(' ') || undefined;
</script>

{#snippet error(key: keyof EventFormErrors, id: string)}
	{#if errors[key]}
		<p id="{id}-error" class="font-semibold text-red-700" role="alert">{errors[key]}</p>
	{/if}
{/snippet}

<form
	method="POST"
	enctype="multipart/form-data"
	novalidate
	class="space-y-6"
	use:enhance={() =>
		async ({ update }) => {
			await update({ reset: false });
		}}
>
	{#if errors.form}
		<p class="rounded-card border-2 border-red-700 p-4 font-semibold text-red-700" role="alert">
			{errors.form}
		</p>
	{/if}

	<div class="space-y-2">
		<label for="title" class="block font-semibold">Tittel</label>
		<input
			id="title"
			name="title"
			type="text"
			required
			bind:value={title}
			oninput={titleInput}
			aria-invalid={invalid('title')}
			aria-describedby={describedBy('title', 'title')}
			class={field}
		/>
		{@render error('title', 'title')}
	</div>

	<div class="space-y-2">
		<label for="slug" class="block font-semibold">Adresse</label>
		<p id="slug-hint" class="text-sm text-muted">
			{#if slugLocked}
				Adressen er låst etter publisering.
			{:else}
				Siste del av lenken til møtet. Små bokstaver, tall og bindestrek.
			{/if}
		</p>
		<input
			id="slug"
			name="slug"
			type="text"
			required
			readonly={slugLocked}
			bind:value={slug}
			oninput={slugInput}
			aria-invalid={invalid('slug')}
			aria-describedby={describedBy('slug', 'slug', 'slug-hint')}
			class="{field} read-only:text-muted"
		/>
		{@render error('slug', 'slug')}
	</div>

	<div class="grid gap-6 sm:grid-cols-2">
		<div class="space-y-2">
			<label for="starts_at" class="block font-semibold">Start</label>
			<input
				id="starts_at"
				name="starts_at"
				type="datetime-local"
				required
				bind:value={startsAt}
				aria-invalid={invalid('startsAt')}
				aria-describedby={describedBy('startsAt', 'starts_at')}
				class={field}
			/>
			{@render error('startsAt', 'starts_at')}
		</div>
		<div class="space-y-2">
			<label for="ends_at" class="block font-semibold">Slutt</label>
			<input
				id="ends_at"
				name="ends_at"
				type="datetime-local"
				required
				value={values.ends_at}
				aria-invalid={invalid('endsAt')}
				aria-describedby={describedBy('endsAt', 'ends_at')}
				class={field}
			/>
			{@render error('endsAt', 'ends_at')}
		</div>
	</div>

	<div class="space-y-2">
		<label for="venue_name" class="block font-semibold">Sted</label>
		<input id="venue_name" name="venue_name" type="text" value={values.venue_name} class={field} />
	</div>

	<div class="space-y-2">
		<label for="venue_address" class="block font-semibold">Gateadresse</label>
		<input
			id="venue_address"
			name="venue_address"
			type="text"
			value={values.venue_address}
			class={field}
		/>
	</div>

	<div class="space-y-2">
		<label for="map_url" class="block font-semibold">Kartlenke</label>
		<input
			id="map_url"
			name="map_url"
			type="url"
			value={values.map_url}
			aria-invalid={invalid('mapUrl')}
			aria-describedby={describedBy('mapUrl', 'map_url')}
			class={field}
		/>
		{@render error('mapUrl', 'map_url')}
	</div>

	<div class="space-y-2">
		<span id="description-label" class="block font-semibold">Beskrivelse</span>
		<RichTextEditor
			name="description"
			value={values.description}
			labelledby="description-label"
			describedby={errors.description ? 'description-error' : undefined}
		/>
		{@render error('description', 'description')}
	</div>

	<CoverField
		{coverUrl}
		alt={values.cover_alt}
		removeChecked={values.remove_cover === 'yes'}
		coverError={errors.cover}
		altError={errors.coverAlt}
	/>

	{#if showAttendance}
		<div class="space-y-2">
			<label for="attendee_count" class="block font-semibold">
				{mode === 'past' ? 'Antall deltakere' : 'Faktisk oppmøte'}
			</label>
			<p id="attendee_count-hint" class="text-sm text-muted">
				{mode === 'past' ? 'Hvor mange kom.' : 'Valgfritt: hvor mange som kom.'}
			</p>
			<input
				id="attendee_count"
				name="attendee_count"
				type="number"
				min="0"
				max="100000"
				step="1"
				inputmode="numeric"
				required={mode === 'past'}
				value={values.attendee_count}
				aria-invalid={invalid('attendeeCount')}
				aria-describedby={describedBy('attendeeCount', 'attendee_count', 'attendee_count-hint')}
				class="{field} sm:w-48"
			/>
			{@render error('attendeeCount', 'attendee_count')}
		</div>
	{/if}

	<div class="flex flex-wrap gap-3">
		{@render children?.()}
	</div>
</form>
