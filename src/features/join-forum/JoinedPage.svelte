<script lang="ts">
	import { resolve } from '$app/paths';
	import type { Snippet } from 'svelte';

	let {
		forumName,
		slug,
		name,
		followedMessage,
		more
	}: {
		forumName: string;
		slug: string;
		/** The name on the person's profile; empty if none. */
		name: string;
		/** e.g. «Du følger nå også Testforum.» after «Andre forum». */
		followedMessage?: string;
		/** Other forums to follow (the route supplies them). */
		more?: Snippet;
	} = $props();
</script>

<svelte:head>
	<title>Du er med i {forumName} · MøtOpp</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<section class="mx-auto max-w-md space-y-8">
	<div class="space-y-3">
		<h1 class="font-title text-3xl font-bold">Du er med i {forumName}!</h1>
		<p class="text-muted">Du får e-post når det kommer nye møter.</p>
		<!-- Shown so a stranger who joined someone else's address can be spotted. -->
		<p>
			{#if name}
				Navnet ditt er {name}.
			{:else}
				Du har ikke lagt inn navn ennå.
			{/if}
			<a href={resolve('/me')} class="font-semibold text-accent underline">Endre</a>
		</p>
		<a
			href={resolve('/[forum]', { forum: slug })}
			class="inline-block font-semibold text-accent underline"
		>
			Gå til {forumName}
		</a>
	</div>
	{#if followedMessage}
		<p role="status" class="font-semibold">{followedMessage}</p>
	{/if}
	{@render more?.()}
</section>
