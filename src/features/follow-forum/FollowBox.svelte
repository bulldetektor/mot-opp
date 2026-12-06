<script lang="ts">
	import { enhance } from '$app/forms';

	let {
		slug,
		forumName,
		following,
		source
	}: { slug: string; forumName: string; following: boolean; source: string } = $props();

	const primary =
		'w-full cursor-pointer rounded-card bg-accent px-5 py-3 font-semibold text-on-accent transition hover:brightness-90 sm:w-auto';
	const secondary =
		'cursor-pointer rounded-card border border-line px-5 py-3 font-semibold transition hover:bg-line/30';
</script>

{#if following}
	<form
		method="POST"
		action="/{slug}/join?/unfollow"
		use:enhance
		class="flex flex-wrap items-center gap-3"
	>
		<p class="font-semibold" role="status">Du følger {forumName}</p>
		<button type="submit" class={secondary}>Slutt å følge</button>
	</form>
{:else}
	<form method="POST" action="/{slug}/join?/follow" use:enhance>
		<input type="hidden" name="source" value={source} />
		<button type="submit" class={primary}>Følg {forumName}</button>
	</form>
{/if}
