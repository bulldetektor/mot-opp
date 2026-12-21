<script lang="ts">
	import { resolve } from '$app/paths';
	import { formatDate, isoToOsloLocal } from '#shared/format/oslo-time.ts';
	import { attendeeCountLabel } from '#features/rsvp';
	import type { Attendee } from './types';

	let {
		forum,
		event,
		attendees
	}: {
		forum: { slug: string; name: string };
		event: { id: string; title: string; startsAt: string };
		attendees: Attendee[];
	} = $props();

	const countLabel = $derived(attendeeCountLabel({ kind: 'signed_up', count: attendees.length }));
	const csvHref = $derived(
		resolve('/admin/[forum]/events/[id]/attendees.csv', { forum: forum.slug, id: event.id })
	);
	const when = (iso: string) => isoToOsloLocal(iso).replace('T', ' ');
	const cell = 'px-3 py-2 text-left align-top';
</script>

<svelte:head>
	<title>Deltakere · {event.title} · {forum.name} · MøtOpp</title>
</svelte:head>

<div class="space-y-6">
	<div class="space-y-3">
		<a
			href={resolve('/admin/[forum]/events/[id]', { forum: forum.slug, id: event.id })}
			class="inline-block text-sm font-semibold text-accent underline"
		>
			Rediger {event.title}
		</a>
		<h1 class="font-title text-3xl font-bold">Deltakere</h1>
		<p class="text-muted">
			{event.title} · <span class="first-letter:uppercase">{formatDate(event.startsAt)}</span>
		</p>
	</div>

	{#if attendees.length === 0}
		<p>Ingen påmeldte</p>
	{:else}
		<p class="flex flex-wrap items-center gap-4">
			<span class="font-semibold">{countLabel}</span>
			<a
				href={csvHref}
				download
				class="rounded-card border border-line px-4 py-2 font-semibold no-underline transition hover:bg-surface"
			>
				Last ned CSV
			</a>
		</p>
		<div class="overflow-x-auto">
			<table class="w-full border-collapse text-sm">
				<thead>
					<tr class="border-b border-line">
						<th scope="col" class={cell}>Navn</th>
						<th scope="col" class={cell}>E-post</th>
						<th scope="col" class={cell}>Firma</th>
						<th scope="col" class={cell}>Anonym</th>
						<th scope="col" class={cell}>Påmeldt</th>
					</tr>
				</thead>
				<tbody class="divide-y divide-line">
					{#each attendees as attendee, i (i)}
						<tr>
							<th scope="row" class="{cell} font-semibold">{attendee.name}</th>
							<td class={cell}>{attendee.email ?? ''}</td>
							<td class={cell}>{attendee.company ?? ''}</td>
							<td class={cell}>{attendee.anonymous ? 'Ja' : 'Nei'}</td>
							<td class={cell}>{when(attendee.respondedAt)}</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	{/if}
</div>
