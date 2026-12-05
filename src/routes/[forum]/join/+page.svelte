<script lang="ts">
	import { JoinPage } from '#features/join-forum';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<JoinPage
	forumName={data.forum.name}
	slug={data.forum.slug}
	source={data.source}
	siteKey={data.siteKey}
	{form}
/>
