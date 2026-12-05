<script lang="ts">
	import '../app.css';
	import favicon from '#shared/assets/favicon.svg';
	import SiteShell from '#shared/ui/SiteShell.svelte';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
</svelte:head>

<SiteShell signedIn={data.signedIn}>
	{@render children()}
</SiteShell>
