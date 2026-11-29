<script lang="ts">
	import { EventPage } from '#features/view-event';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<EventPage event={data.event} />
