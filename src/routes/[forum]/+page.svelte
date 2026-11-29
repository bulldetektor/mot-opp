<script lang="ts">
	import { ForumPage } from '#features/view-forum';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<ForumPage forum={data.forum} upcoming={data.upcoming} past={data.past} />
