<script lang="ts">
	import { resolve } from '$app/paths';
	import type { ForumDetails } from './types';

	let { forum }: { forum: ForumDetails } = $props();
</script>

<svelte:head>
	<title>{forum.name} · MøtOpp</title>
</svelte:head>

<article class="space-y-6">
	<a href={resolve('/')} class="inline-block text-sm font-semibold text-accent underline">
		Alle forum
	</a>
	<h1 class="font-title text-4xl font-bold sm:text-5xl">{forum.name}</h1>
	<!-- Plain text: never render forum text as HTML. -->
	<p class="text-lg whitespace-pre-line text-muted">{forum.description}</p>
</article>
