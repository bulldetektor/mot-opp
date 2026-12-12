<script lang="ts">
	import { AdminOverview } from '#features/edit-event';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<AdminOverview forum={data.forum} upcoming={data.upcoming} past={data.past} />
