<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';

	// Never show page.error.message: it may contain raw technical details.
	const notFound = $derived(page.status === 404);
</script>

<svelte:head>
	<title>{notFound ? 'Fant ikke siden' : 'Noe gikk galt'} · MøtOpp</title>
</svelte:head>

<section class="space-y-4">
	<h1 class="font-title text-3xl font-bold">{notFound ? 'Fant ikke siden' : 'Noe gikk galt'}</h1>
	<p class="text-muted">
		{notFound
			? 'Siden finnes ikke, eller den er flyttet.'
			: 'Prøv igjen om litt. Hvis feilen vedvarer, si ifra til arrangøren.'}
	</p>
	<a href={resolve('/')} class="font-semibold text-accent underline">Til forsiden</a>
</section>
