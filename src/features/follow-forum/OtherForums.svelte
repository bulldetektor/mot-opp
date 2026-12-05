<script lang="ts">
	import { enhance } from '$app/forms';
	import type { ForumFollowing } from './types';

	let { forums }: { forums: ForumFollowing[] } = $props();
</script>

{#if forums.length > 0}
	<form method="POST" action="?/followOthers" use:enhance class="space-y-4">
		<fieldset class="space-y-3">
			<legend class="font-title text-xl font-bold">Andre forum på MøtOpp</legend>
			{#each forums as forum (forum.slug)}
				<label class="flex items-center gap-3">
					<input type="checkbox" name="slug" value={forum.slug} class="size-5 accent-accent" />
					<span>{forum.name}</span>
				</label>
			{/each}
		</fieldset>
		<button
			type="submit"
			class="w-full cursor-pointer rounded-card bg-accent px-5 py-3 font-semibold text-on-accent transition hover:brightness-90 sm:w-auto"
		>
			Følg valgte
		</button>
	</form>
{/if}
