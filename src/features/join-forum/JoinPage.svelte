<script lang="ts">
	import JoinForm from './JoinForm.svelte';
	import type { JoinFormState } from './types';

	let {
		forumName,
		slug,
		source,
		siteKey,
		form
	}: {
		forumName: string;
		slug: string;
		source: string;
		siteKey: string;
		form?: JoinFormState | null;
	} = $props();
</script>

<svelte:head>
	<title>Bli med i {forumName} · MøtOpp</title>
</svelte:head>

<section class="mx-auto max-w-md space-y-6">
	<div class="space-y-3">
		<h1 class="font-title text-3xl font-bold">Bli med i {forumName}</h1>
		<p class="text-muted">
			Skriv inn e-postadressen og navnet ditt, så sender vi deg en lenke for å bekrefte. Etterpå får
			du e-post om møter i forumet.
		</p>
	</div>
	<JoinForm {forumName} {slug} {source} {siteKey} {form} />
</section>
