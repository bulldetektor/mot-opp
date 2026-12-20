<script lang="ts">
	import { RsvpSection } from '#features/rsvp';
	import { EventPage } from '#features/view-event';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<EventPage event={data.event}>
	{#snippet rsvp()}
		<RsvpSection
			eventId={data.event.id}
			forumSlug={data.event.forumSlug}
			forumName={data.event.forumName}
			eventPath="/{data.event.forumSlug}/{data.event.slug}"
			window={data.window}
			panel={data.rsvp}
			following={data.following}
			{form}
		/>
	{/snippet}
</EventPage>
