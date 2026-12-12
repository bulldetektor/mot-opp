<script lang="ts">
	import { EditEventPage } from '#features/edit-event';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<EditEventPage
	forum={data.forum}
	mode={data.past ? 'past' : 'event'}
	event={null}
	values={form?.values ?? data.values}
	errors={form?.errors ?? {}}
	coverUrl={null}
	saved={false}
/>
