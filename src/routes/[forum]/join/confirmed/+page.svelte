<script lang="ts">
	import { OtherForums } from '#features/follow-forum';
	import { JoinedPage } from '#features/join-forum';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const followedMessage = $derived(
		form?.followed?.length ? `Du følger nå også ${form.followed.join(', ')}.` : undefined
	);
</script>

<JoinedPage forumName={data.forum.name} slug={data.forum.slug} name={data.name} {followedMessage}>
	{#snippet more()}
		<OtherForums forums={data.others} />
	{/snippet}
</JoinedPage>
