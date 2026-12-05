<script lang="ts">
	import { resolve } from '$app/paths';
	import type { Snippet } from 'svelte';

	let { signedIn, children }: { signedIn: boolean; children: Snippet } = $props();
</script>

<div class="flex min-h-screen flex-col">
	<header class="border-b border-line bg-surface">
		<div
			class="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-4"
		>
			<a href={resolve('/')} class="font-title text-xl font-bold text-ink no-underline">MøtOpp</a>
			<nav aria-label="Konto" class="flex items-center gap-4 text-sm font-semibold">
				{#if signedIn}
					<a href={resolve('/me')} class="text-accent underline">Min side</a>
					<!-- A POST form: signing out must never happen on a plain link (GET). -->
					<form method="POST" action={resolve('/log-out')}>
						<button type="submit" class="cursor-pointer text-accent underline">Logg ut</button>
					</form>
				{:else}
					<a href={resolve('/log-in')} class="text-accent underline">Logg inn</a>
				{/if}
			</nav>
		</div>
	</header>

	<main class="mx-auto w-full max-w-3xl flex-1 px-4 py-10">
		{@render children()}
	</main>

	<footer class="border-t border-line">
		<div class="mx-auto max-w-3xl px-4 py-6 text-sm text-muted">MøtOpp · Kristiansund</div>
	</footer>
</div>
