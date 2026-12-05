<script lang="ts">
	import { enhance } from '$app/forms';
	import type { ForumFollowing } from './types';

	let { forums }: { forums: ForumFollowing[] } = $props();
</script>

<ul class="space-y-3">
	{#each forums as forum (forum.slug)}
		<li>
			<form
				method="POST"
				action={forum.following ? '?/unfollow' : '?/follow'}
				use:enhance
				class="flex items-center justify-between gap-4"
			>
				<input type="hidden" name="slug" value={forum.slug} />
				<span id="forum-{forum.slug}">{forum.name}</span>
				<button
					type="submit"
					role="switch"
					aria-checked={forum.following}
					aria-labelledby="forum-{forum.slug}"
					class="cursor-pointer rounded-card border px-4 py-2 font-semibold transition {forum.following
						? 'border-accent bg-accent text-on-accent'
						: 'border-line bg-surface text-ink'}"
				>
					{forum.following ? 'Følger' : 'Følger ikke'}
				</button>
			</form>
		</li>
	{/each}
</ul>
