<script lang="ts">
	import { JoinForm } from '#features/join-forum';
	import { ForumPage } from '#features/view-forum';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<ForumPage forum={data.forum} upcoming={data.upcoming} past={data.past}>
	{#snippet join()}
		<!-- Signed-in visitors get a follow button later. -->
		{#if !data.signedIn}
			<section class="space-y-4 rounded-card border border-line bg-surface p-5">
				<h2 class="font-title text-xl font-bold">Bli med i {data.forum.name}</h2>
				<JoinForm
					forumName={data.forum.name}
					slug={data.forum.slug}
					source="signup"
					siteKey={data.siteKey}
				/>
			</section>
		{/if}
	{/snippet}
</ForumPage>
