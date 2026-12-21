<script lang="ts">
	import { resolve } from '$app/paths';
	import { formatDate } from '#shared/format/oslo-time.ts';
	import { STATUS_LABELS } from './form-values';
	import type { AdminEventListItem } from './types';

	let {
		forum,
		upcoming,
		past
	}: {
		forum: { slug: string; name: string };
		upcoming: AdminEventListItem[];
		past: AdminEventListItem[];
	} = $props();

	const newHref = $derived(resolve('/admin/[forum]/events/new', { forum: forum.slug }));
	const button =
		'inline-block rounded-card px-5 py-3 font-semibold no-underline transition hover:brightness-90';
</script>

<svelte:head>
	<title>Møter i {forum.name} · MøtOpp</title>
</svelte:head>

{#snippet list(id: string, title: string, events: AdminEventListItem[])}
	<section aria-labelledby={id} class="space-y-4">
		<h2 {id} class="font-title text-2xl font-bold">{title}</h2>
		{#if events.length === 0}
			<p class="text-muted">Ingen møter.</p>
		{:else}
			<ul class="divide-y divide-line rounded-card border border-line bg-surface">
				{#each events as event (event.id)}
					<li class="flex flex-wrap items-center gap-x-4 gap-y-1 p-4">
						<span class="w-full text-sm text-muted first-letter:uppercase sm:w-auto">
							{formatDate(event.startsAt)}
						</span>
						<span class="flex-1 font-semibold">{event.title}</span>
						<span class="rounded-card border border-line px-2 py-0.5 text-xs font-semibold">
							{STATUS_LABELS[event.status]}
						</span>
						{#if event.status !== 'draft'}
							<a
								href={resolve('/admin/[forum]/events/[id]/attendees', {
									forum: forum.slug,
									id: event.id
								})}
								class="text-sm text-accent underline"
								title="Deltakere"
							>
								{event.countLabel ?? '–'}<span class="sr-only"> deltakere for {event.title}</span>
							</a>
						{:else}
							<span class="text-sm text-muted" title="Deltakere">–</span>
						{/if}
						<a
							href={resolve('/admin/[forum]/events/[id]', { forum: forum.slug, id: event.id })}
							class="font-semibold text-accent underline"
						>
							Rediger<span class="sr-only"> {event.title}</span>
						</a>
					</li>
				{/each}
			</ul>
		{/if}
	</section>
{/snippet}

<div class="space-y-10">
	<div class="space-y-4">
		<h1 class="font-title text-3xl font-bold">Møter i {forum.name}</h1>
		<div class="flex flex-wrap gap-3">
			<a href={newHref} class="{button} bg-accent text-on-accent">Nytt møte</a>
			<a href="{newHref}?past" class="{button} border border-line bg-surface text-ink">
				Registrer tidligere møte
			</a>
		</div>
	</div>

	{@render list('upcoming-heading', 'Kommende', upcoming)}
	{@render list('past-heading', 'Tidligere', past)}
</div>
