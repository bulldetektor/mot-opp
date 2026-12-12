<script lang="ts">
	import { resolve } from '$app/paths';
	import { EditEventPage } from '#features/edit-event';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const secondary =
		'cursor-pointer rounded-card border border-line px-5 py-3 font-semibold transition hover:bg-surface';
</script>

{#snippet actions()}
	{#if data.event.status === 'draft'}
		<button type="submit" formaction="?/publish" class={secondary}>Publiser</button>
	{:else if data.event.status === 'published' && !data.event.isHistorical}
		<button type="submit" formaction="?/unpublish" class={secondary}>Gjør om til utkast</button>
	{/if}
{/snippet}

{#snippet notice()}
	{#if form?.published}
		<p class="font-semibold" role="status">
			Publisert. Møtet vises nå på
			<a href={resolve('/[forum]', { forum: data.forum.slug })} class="text-accent underline">
				forumsiden
			</a>.
		</p>
	{:else if form?.unpublished}
		<p class="font-semibold" role="status">Møtet er nå et utkast.</p>
	{/if}
{/snippet}

<EditEventPage
	siteUrl={data.siteUrl}
	forum={data.forum}
	mode={data.event.isHistorical ? 'past' : 'event'}
	event={data.event}
	values={form?.values ?? data.values}
	errors={form?.errors ?? {}}
	coverUrl={data.coverUrl}
	saved={form?.saved === true}
	{notice}
	{actions}
/>
