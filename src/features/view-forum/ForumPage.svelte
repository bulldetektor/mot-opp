<script lang="ts">
	import type { Snippet } from 'svelte';
	import { resolve } from '$app/paths';
	import EventList from './EventList.svelte';
	import type { ForumPageData } from './types';

	let {
		forum,
		upcoming,
		past,
		join
	}: ForumPageData & {
		/** Sign-up box shown under the description (the route supplies it). */
		join?: Snippet;
	} = $props();
</script>

<svelte:head>
	<title>{forum.name} · MøtOpp</title>
</svelte:head>

<article class="space-y-10">
	<div class="space-y-6">
		<a href={resolve('/')} class="inline-block text-sm font-semibold text-accent underline">
			Alle forum
		</a>
		<h1 class="font-title text-4xl font-bold sm:text-5xl">{forum.name}</h1>
		<!-- Plain text: never render forum text as HTML. -->
		<p class="text-lg whitespace-pre-line text-muted">{forum.description}</p>
		{@render join?.()}
		<a
			href={resolve('/[forum]/calendar.ics', { forum: forum.slug })}
			class="inline-block text-sm font-semibold text-accent underline"
			data-sveltekit-reload
		>
			Abonner på kalenderen
		</a>
	</div>

	<EventList
		title="Kommende møter"
		forumSlug={forum.slug}
		events={upcoming}
		emptyText="Ingen kommende møter."
	/>
	<EventList
		title="Tidligere møter"
		forumSlug={forum.slug}
		events={past}
		emptyText="Ingen tidligere møter."
	/>
</article>
