<script lang="ts">
	import '../app.css';
	import favicon from '#shared/assets/favicon.svg';
	import SiteShell from '#shared/ui/SiteShell.svelte';
	import type { LayoutProps } from './$types';
	import { onMount } from 'svelte';

	let { data, children }: LayoutProps = $props();

	// Marker for e2e tests: forms only work as intended once the page is hydrated.
	onMount(() => {
		document.documentElement.dataset.hydrated = '';
	});
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
</svelte:head>

<SiteShell signedIn={data.signedIn}>
	{@render children()}
</SiteShell>
