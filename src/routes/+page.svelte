<script lang="ts">
	import { PortalPage } from '#features/portal';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<PortalPage forums={data.forums} />
