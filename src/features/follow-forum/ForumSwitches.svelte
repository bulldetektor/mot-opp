<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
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
				<span class="flex flex-wrap items-baseline gap-x-3">
					<span id="forum-{forum.slug}">{forum.name}</span>
					{#if forum.canAdmin}
						<a
							href={resolve('/admin/[forum]', { forum: forum.slug })}
							class="text-sm font-semibold text-accent underline"
						>
							Administrer<span class="sr-only"> {forum.name}</span>
						</a>
					{/if}
				</span>
				<!-- Looks like an on/off switch: the knob slides right and the track fills when
				     following. The state text sits next to it, so the button reads as a setting,
				     not as an action label. -->
				<button
					type="submit"
					role="switch"
					aria-checked={forum.following}
					aria-labelledby="forum-{forum.slug}"
					class="group flex cursor-pointer items-center gap-3 rounded-full focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent"
				>
					<span class="text-sm text-muted">{forum.following ? 'Følger' : 'Følger ikke'}</span>
					<span
						aria-hidden="true"
						class="relative inline-flex h-7 w-12 shrink-0 rounded-full border transition group-hover:brightness-90 {forum.following
							? 'border-accent bg-accent'
							: 'border-line bg-muted/25'}"
					>
						<span
							class="absolute top-0.5 left-0.5 size-5.5 rounded-full bg-white shadow transition-transform {forum.following
								? 'translate-x-5'
								: ''}"
						></span>
					</span>
				</button>
			</form>
		</li>
	{/each}
</ul>
