<script lang="ts">
	import { resolve } from '$app/paths';
	import type { Snippet } from 'svelte';

	let { children }: { children: Snippet } = $props();
</script>

<div class="flex min-h-screen flex-col">
	<header class="border-b border-line bg-surface">
		<div class="mx-auto max-w-3xl px-4 py-4">
			<a href={resolve('/')} class="font-title text-xl font-bold text-ink no-underline">MøtOpp</a>
		</div>
	</header>

	<main class="mx-auto w-full max-w-3xl flex-1 px-4 py-10">
		{@render children()}
	</main>

	<footer class="border-t border-line">
		<div class="mx-auto max-w-3xl px-4 py-6 text-sm text-muted">MøtOpp · Kristiansund</div>
	</footer>
</div>
