<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import type { Snippet } from 'svelte';
	import EventForm from '#shared/event-form/EventForm.svelte';
	import type {
		EventFormErrors,
		EventFormMode,
		EventFormValues
	} from '#shared/event-form/types.ts';
	import { STATUS_LABELS } from './form-values';
	import type { AdminEvent } from './types';

	// New meeting (event = null) or edit an existing one. `actions` adds buttons to the
	// form after «Lagre» (publishing).

	let {
		forum,
		mode,
		event,
		values,
		errors,
		coverUrl,
		saved,
		siteUrl = '',
		notice = null,
		actions
	}: {
		forum: { slug: string; name: string };
		mode: EventFormMode;
		event: AdminEvent | null;
		values: EventFormValues;
		errors: EventFormErrors;
		coverUrl: string | null;
		saved: boolean;
		siteUrl?: string;
		notice?: Snippet | null;
		actions?: Snippet;
	} = $props();

	const heading = $derived(
		event ? 'Rediger møte' : mode === 'past' ? 'Registrer tidligere møte' : 'Nytt møte'
	);
	// The public path is fixed at publishing; before that it follows the title.
	const webAddress = $derived(
		event?.publishedAt
			? resolve('/[forum]/[event]', { forum: forum.slug, event: event.slug })
			: null
	);
	const canDelete = $derived(event !== null && (event.publishedAt === null || event.isHistorical));
	const primary =
		'cursor-pointer rounded-card bg-accent px-5 py-3 font-semibold text-on-accent transition hover:brightness-90';
</script>

<svelte:head>
	<title>{heading} · {forum.name} · MøtOpp</title>
</svelte:head>

<div class="space-y-8">
	<div class="space-y-3">
		<a
			href={resolve('/admin/[forum]', { forum: forum.slug })}
			class="inline-block text-sm font-semibold text-accent underline"
		>
			Møter i {forum.name}
		</a>
		<h1 class="font-title text-3xl font-bold">{heading}</h1>
		{#if !event && mode === 'past'}
			<p>Møtet publiseres med en gang og sender ingen e-post.</p>
		{/if}
		{#if event}
			<p>
				<span class="rounded-card border border-line px-2 py-0.5 text-xs font-semibold">
					{STATUS_LABELS[event.status]}
				</span>
			</p>
		{/if}
	</div>

	{#if event}
		<p class="text-sm">
			{#if webAddress}
				<span class="font-semibold">Nettadresse</span>
				<a href={webAddress} class="text-accent underline">
					{new URL(siteUrl).host}{webAddress}
				</a>
			{:else}
				Nettadressen lages fra tittelen når møtet publiseres.
			{/if}
		</p>
		{#if event.status !== 'draft'}
			<p class="text-sm">
				<a
					href={resolve('/admin/[forum]/events/[id]/attendees', {
						forum: forum.slug,
						id: event.id
					})}
					class="font-semibold text-accent underline"
				>
					Deltakere
				</a>
			</p>
		{/if}
	{/if}

	<!-- Remount after a save, so the form shows exactly what was stored. -->
	{#key event}
		<EventForm {mode} {values} {errors} {coverUrl}>
			{#if event}
				<button type="submit" formaction="?/save" class={primary}>
					{event.status === 'draft' ? 'Lagre utkast' : 'Lagre'}
				</button>
				{@render actions?.()}
			{:else}
				<button type="submit" class={primary}>{mode === 'past' ? 'Lagre' : 'Lagre utkast'}</button>
			{/if}
		</EventForm>
	{/key}

	{#if saved}
		<p class="font-semibold" role="status">Lagret</p>
	{/if}
	{@render notice?.()}

	{#if canDelete}
		<form
			method="POST"
			action="?/delete"
			class="border-t border-line pt-6"
			use:enhance={({ cancel }) => {
				if (!confirm('Slette møtet for godt?')) cancel();
			}}
		>
			<button
				type="submit"
				class="cursor-pointer rounded-card border border-red-700 px-5 py-3 font-semibold text-red-700 transition hover:bg-red-50"
			>
				Slett møtet
			</button>
		</form>
	{/if}
</div>
