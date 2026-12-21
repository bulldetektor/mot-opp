<script lang="ts">
	import type { Snippet } from 'svelte';
	import { resolve } from '$app/paths';
	import { formatWhen } from '#shared/format/oslo-time.ts';
	import type { EventDetails } from './types';

	let { event, rsvp }: { event: EventDetails; rsvp?: Snippet } = $props();
</script>

<svelte:head>
	<title>{event.title} · {event.forumName}</title>
</svelte:head>

<article class="space-y-8">
	{#if event.cover}
		<img src={event.cover.url} alt={event.cover.alt} class="mx-auto w-auto max-w-full" />
	{/if}
	<div class="space-y-4">
		<a
			href={resolve('/[forum]', { forum: event.forumSlug })}
			class="inline-block text-sm font-semibold text-accent underline"
		>
			{event.forumName}
		</a>
		<h1 class="font-title text-4xl font-bold sm:text-5xl">{event.title}</h1>
		{#if event.cancelled}
			<p class="rounded-card border-2 border-ink bg-surface p-4 font-semibold text-ink">
				Møtet er avlyst.
			</p>
		{/if}
	</div>

	<dl class="grid gap-4 rounded-card border border-line bg-surface p-6 sm:grid-cols-2">
		<div>
			<dt class="text-sm text-muted">Når</dt>
			<dd>
				<span class="block first-letter:uppercase">{formatWhen(event.startsAt, event.endsAt)}</span>
			</dd>
		</div>
		{#if event.venueName || event.venueAddress || event.venuePostalCode || event.venueCity}
			<div>
				<dt class="text-sm text-muted">Hvor</dt>
				<dd>
					{#if event.venueName}<span class="block">{event.venueName}</span>{/if}
					{#if event.venueAddress}<span class="block">{event.venueAddress}</span>{/if}
					{#if event.venuePostalCode || event.venueCity}
						<span class="block">{`${event.venuePostalCode} ${event.venueCity}`.trim()}</span>
					{/if}
					{#if event.mapUrl}
						<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- external map link -->
						<a href={event.mapUrl} rel="noopener noreferrer" class="text-accent underline">
							Vis kart
						</a>
					{/if}
				</dd>
			</div>
		{/if}
		{#if event.directions}
			<div>
				<dt class="text-sm text-muted">Slik finner du fram</dt>
				<dd class="whitespace-pre-line">{event.directions}</dd>
			</div>
		{/if}
		{#if event.countLabel !== null}
			<div>
				<dt class="text-sm text-muted">Deltakere</dt>
				<dd>{event.countLabel}</dd>
			</div>
		{/if}
	</dl>

	{@render rsvp?.()}

	<p>
		<a
			href={resolve('/[forum]/[event]/calendar.ics', {
				forum: event.forumSlug,
				event: event.slug
			})}
			class="inline-block rounded-card border border-line bg-surface px-4 py-2 font-semibold text-ink"
			data-sveltekit-reload
		>
			Legg til i kalender
		</a>
	</p>

	{#if event.descriptionHtml}
		<div class="rich-text space-y-4">
			<!-- eslint-disable-next-line svelte/no-at-html-tags -- produced by renderWebHtml's whitelist -->
			{@html event.descriptionHtml}
		</div>
	{/if}
</article>
