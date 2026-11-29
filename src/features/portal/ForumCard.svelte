<script lang="ts">
	import { resolve } from '$app/paths';
	import type { ForumSummary } from './types';

	let { forum }: { forum: ForumSummary } = $props();
</script>

<a
	href={resolve('/[forum]', { forum: forum.slug })}
	class="block space-y-2 rounded-card border border-line bg-surface p-6 no-underline hover:border-accent"
>
	<h3 class="font-title text-xl font-bold text-ink">{forum.name}</h3>
	<p class="line-clamp-3 text-muted">{forum.description}</p>
</a>
