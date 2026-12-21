<script lang="ts">
	import { resolve } from '$app/paths';
	import { formatWhen } from '#shared/format/oslo-time.ts';
	import type { MyRsvp } from './types';

	let { upcoming, past }: { upcoming: MyRsvp[]; past: MyRsvp[] } = $props();
</script>

{#snippet meetings(heading: string, items: MyRsvp[])}
	{#if items.length > 0}
		<h3 class="font-semibold">{heading}</h3>
		<ul class="space-y-3">
			{#each items as m (`${m.forumSlug}/${m.eventSlug}`)}
				<li>
					<a
						href={resolve('/[forum]/[event]', { forum: m.forumSlug, event: m.eventSlug })}
						class="font-semibold text-accent underline"
					>
						{m.title}
					</a>
					{#if m.cancelled}
						<span
							class="ml-2 rounded-card border border-ink px-2 py-0.5 text-xs font-semibold text-ink uppercase"
						>
							Avlyst
						</span>
					{/if}
					<p class="text-sm">{m.forumName} · {formatWhen(m.startsAt, m.endsAt)}</p>
				</li>
			{/each}
		</ul>
	{/if}
{/snippet}

<section class="mx-auto mt-10 max-w-md space-y-4">
	<h2 class="font-title text-xl font-bold">Mine påmeldinger</h2>
	{#if upcoming.length === 0 && past.length === 0}
		<p>Du er ikke påmeldt noen møter</p>
	{:else}
		{@render meetings('Kommende', upcoming)}
		{@render meetings('Tidligere', past)}
	{/if}
</section>
