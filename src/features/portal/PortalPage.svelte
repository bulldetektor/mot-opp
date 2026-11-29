<script lang="ts">
	import ForumCard from './ForumCard.svelte';
	import type { ForumSummary } from './types';

	let { forums }: { forums: ForumSummary[] } = $props();
</script>

<svelte:head>
	<title>MøtOpp</title>
</svelte:head>

<section class="space-y-10">
	<div class="space-y-3">
		<h1 class="font-title text-4xl font-bold sm:text-5xl">MøtOpp</h1>
		<p class="text-lg text-muted">Felles møteplass for faglige forum i Kristiansund.</p>
	</div>

	<div class="space-y-4">
		<h2 class="font-title text-2xl font-bold">Forum</h2>
		{#if forums.length === 0}
			<p class="text-muted">Ingen forum er publisert ennå.</p>
		{:else}
			<ul class="grid gap-4 sm:grid-cols-2">
				{#each forums as forum (forum.slug)}
					<li><ForumCard {forum} /></li>
				{/each}
			</ul>
		{/if}
	</div>
</section>
