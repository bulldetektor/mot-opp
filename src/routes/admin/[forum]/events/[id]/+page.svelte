<script lang="ts">
	import { EditEventPage } from '#features/edit-event';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<EditEventPage
	forum={data.forum}
	mode={data.event.isHistorical ? 'past' : 'event'}
	event={data.event}
	values={form?.values ?? data.values}
	errors={form?.errors ?? {}}
	coverUrl={data.coverUrl}
	saved={form?.saved === true}
/>
