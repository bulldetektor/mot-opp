<script lang="ts">
	import { resolve } from '$app/paths';
	import { formatDate, formatTimeRange } from '#shared/format/oslo-time.ts';
	import type { EventSummary } from './types';

	let {
		title,
		forumSlug,
		events,
		emptyText
	}: { title: string; forumSlug: string; events: EventSummary[]; emptyText: string } = $props();

	const headingId = $derived(`${title.toLowerCase().replace(/\W+/g, '-')}-heading`);
</script>

<section aria-labelledby={headingId} class="space-y-4">
	<h2 id={headingId} class="font-title text-2xl font-bold">{title}</h2>
	{#if events.length === 0}
		<p class="text-muted">{emptyText}</p>
	{:else}
		<ul class="space-y-3">
			{#each events as event (event.slug)}
				<li>
					<a
						href={resolve('/[forum]/[event]', { forum: forumSlug, event: event.slug })}
						class="block space-y-1 rounded-card border border-line bg-surface p-5 no-underline hover:border-accent"
					>
						<div class="flex flex-wrap items-center gap-2">
							<h3 class="font-title text-lg font-bold text-ink">{event.title}</h3>
							{#if event.cancelled}
								<span
									class="rounded-card border border-ink px-2 py-0.5 text-xs font-semibold text-ink uppercase"
								>
									Avlyst
								</span>
							{/if}
						</div>
						<p class="text-muted">
							<span class="inline-block first-letter:uppercase">{formatDate(event.startsAt)}</span>
							· kl. {formatTimeRange(event.startsAt, event.endsAt)}
							{#if event.venueName}· {event.venueName}{/if}
						</p>
						{#if event.attendeeCount !== null}
							<p class="text-sm text-muted">{event.attendeeCount} deltakere</p>
						{/if}
					</a>
				</li>
			{/each}
		</ul>
	{/if}
</section>
