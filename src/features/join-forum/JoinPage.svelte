<script lang="ts">
	import type { Snippet } from 'svelte';
	import JoinForm from './JoinForm.svelte';
	import type { JoinFormState } from './types';

	let {
		forumName,
		slug,
		source,
		siteKey,
		form,
		signedIn
	}: {
		forumName: string;
		slug: string;
		source: string;
		siteKey: string;
		form?: JoinFormState | null;
		/** Replaces the e-mail form for a signed-in visitor (who follows with one press). */
		signedIn?: Snippet;
	} = $props();
</script>

<svelte:head>
	<title>Bli med i {forumName} · MøtOpp</title>
</svelte:head>

<section class="mx-auto max-w-md space-y-6">
	<div class="space-y-3">
		<h1 class="font-title text-3xl font-bold">Bli med i {forumName}</h1>
		{#if !signedIn}
			<p class="text-muted">
				Skriv inn e-postadressen og navnet ditt, så sender vi deg en lenke for å bekrefte. Etterpå
				får du e-post om møter i forumet.
			</p>
		{/if}
	</div>
	{#if signedIn}
		{@render signedIn()}
	{:else}
		<JoinForm {forumName} {slug} {source} {siteKey} {form} />
	{/if}
</section>
