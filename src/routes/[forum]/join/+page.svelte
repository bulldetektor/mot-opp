<script lang="ts">
	import { FollowBox } from '#features/follow-forum';
	import { JoinPage } from '#features/join-forum';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

{#snippet follow()}
	<FollowBox
		slug={data.forum.slug}
		forumName={data.forum.name}
		following={data.following}
		source={data.source}
	/>
{/snippet}

<JoinPage
	forumName={data.forum.name}
	slug={data.forum.slug}
	source={data.source}
	siteKey={data.siteKey}
	{form}
	signedIn={data.signedIn ? follow : undefined}
/>
