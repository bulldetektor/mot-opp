<script lang="ts">
	import { enhance } from '$app/forms';
	import type { Snippet } from 'svelte';
	import { untrack } from 'svelte';
	import { osloLocalToIso } from '#shared/format/oslo-time.ts';
	import { lookupTown } from './postal-town.ts';
	import { durationOptions, startTimeOptions } from './time-options.ts';
	import CoverField from './CoverField.svelte';
	import RichTextEditor from './RichTextEditor.svelte';
	import type { EventFormErrors, EventFormMode, EventFormValues } from './types';

	// The meeting form for new and existing meetings. The action buttons come from the
	// page (`children`), so each page decides which actions it offers.

	let {
		mode,
		values,
		errors,
		coverUrl,
		children
	}: {
		mode: EventFormMode;
		values: EventFormValues;
		errors: EventFormErrors;
		coverUrl: string | null;
		children?: Snippet;
	} = $props();

	const field = 'w-full rounded-card border border-line bg-surface px-4 py-3 text-ink';

	const initial = untrack(() => values);
	let title = $state(initial.title);
	let date = $state(initial.date);
	let startTime = $state(initial.start_time);
	let duration = $state(initial.duration || '120');
	let postalCode = $state(initial.venue_postal_code);
	let city = $state(initial.venue_city);
	// The town a lookup filled in: it is replaced by the next lookup, a typed one is not.
	let lookedUpCity = '';

	async function fillTown() {
		const code = postalCode;
		const town = await lookupTown(code);
		if (town === null || code !== postalCode) return;
		if (city === '' || city === lookedUpCity) {
			city = town;
			lookedUpCity = town;
		}
	}

	const started = $derived.by(() => {
		const iso = osloLocalToIso(`${date}T${startTime}`);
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
			aria-invalid={invalid('title')}
			aria-describedby={describedBy('title', 'title')}
			class={field}
		/>
		{@render error('title', 'title')}
	</div>

	<div class="grid gap-6 sm:grid-cols-3">
		<div class="space-y-2">
			<label for="date" class="block font-semibold">Dato</label>
			<input
				id="date"
				name="date"
				type="date"
				required
				bind:value={date}
				aria-invalid={invalid('date')}
				aria-describedby={describedBy('date', 'date')}
				class={field}
			/>
			{@render error('date', 'date')}
		</div>
		<div class="space-y-2">
			<label for="start_time" class="block font-semibold">Start</label>
			<select
				id="start_time"
				name="start_time"
				required
				bind:value={startTime}
				aria-invalid={invalid('startTime')}
				aria-describedby={describedBy('startTime', 'start_time')}
				class={field}
			>
				{#if startTime === ''}
					<option value="" disabled>Velg tid</option>
				{/if}
				{#each startTimeOptions(startTime) as option (option)}
					<option value={option}>{option}</option>
				{/each}
			</select>
			{@render error('startTime', 'start_time')}
		</div>
		<div class="space-y-2">
			<label for="duration" class="block font-semibold">Varighet</label>
			<select
				id="duration"
				name="duration"
				required
				bind:value={duration}
				aria-invalid={invalid('duration')}
				aria-describedby={describedBy('duration', 'duration')}
				class={field}
			>
				{#each durationOptions(Number(duration) || undefined) as option (option.value)}
					<option value={option.value}>{option.label}</option>
				{/each}
			</select>
			{@render error('duration', 'duration')}
		</div>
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

	<div class="grid gap-6 sm:grid-cols-2">
		<div class="space-y-2">
			<label for="venue_postal_code" class="block font-semibold">Postnummer</label>
			<input
				id="venue_postal_code"
				name="venue_postal_code"
				type="text"
				inputmode="numeric"
				maxlength="4"
				bind:value={postalCode}
				oninput={fillTown}
				aria-invalid={invalid('venuePostalCode')}
				aria-describedby={describedBy('venuePostalCode', 'venue_postal_code')}
				class={field}
			/>
			{@render error('venuePostalCode', 'venue_postal_code')}
		</div>
		<div class="space-y-2">
			<label for="venue_city" class="block font-semibold">Poststed</label>
			<input id="venue_city" name="venue_city" type="text" bind:value={city} class={field} />
		</div>
	</div>

	<div class="space-y-2">
		<label for="venue_name" class="block font-semibold">Lokasjon</label>
		<p id="venue_name-hint" class="text-sm text-muted">Valgfritt, f.eks. Kristiansund bibliotek</p>
		<input
			id="venue_name"
			name="venue_name"
			type="text"
			value={values.venue_name}
			aria-describedby="venue_name-hint"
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
		<label for="directions" class="block font-semibold">Slik finner du fram</label>
		<textarea
			id="directions"
			name="directions"
			rows="3"
			maxlength="1000"
			value={values.directions}
			aria-invalid={invalid('directions')}
			aria-describedby={describedBy('directions', 'directions')}
			class={field}></textarea>
		{@render error('directions', 'directions')}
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
