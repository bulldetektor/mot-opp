<script lang="ts">
	import { anonymousLabel } from './attendee-count';
	import type { PublicAttendee } from './types';

	let { attendees }: { attendees: PublicAttendee[] } = $props();

	// The user's own anonymous entry is shown to them, with a note; others' stay a count.
	const named = $derived(attendees.filter((a) => a.name !== null && (!a.isAnonymous || a.isSelf)));
	const anonymous = $derived(attendees.filter((a) => !named.includes(a)).length);
	const label = $derived(anonymousLabel(anonymous, named.length > 0));
</script>

{#if named.length > 0}
	<ul class="list-disc pl-6">
		{#each named as attendee (attendee)}
			<li>{attendee.name}{attendee.isAnonymous ? ' (du, anonym)' : ''}</li>
		{/each}
	</ul>
{/if}
{#if label}
	<p>{label}</p>
{/if}
