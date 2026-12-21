<script lang="ts">
	import { AttendeesPage } from '#features/list-attendees';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<AttendeesPage forum={data.forum} event={data.event} attendees={data.attendees} />
