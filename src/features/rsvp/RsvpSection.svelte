<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import AttendeeNames from './AttendeeNames.svelte';
	import { ownRsvpLabel } from './rsvp-window';
	import type { RsvpPanel } from './types';

	let {
		eventId,
		forumSlug,
		forumName,
		eventPath,
		window,
		panel,
		following,
		form
	}: {
		eventId: string;
		forumSlug: string;
		forumName: string;
		eventPath: string;
		window: { open: boolean; namesVisible: boolean };
		panel: RsvpPanel;
		following: boolean;
		form: { message?: string; name?: string } | null;
	} = $props();

	const shown = $derived(
		window.open || window.namesVisible || (panel.signedIn && panel.mine !== null) || !!form?.message
	);
	const logIn = $derived(`/log-in?next=${encodeURIComponent(eventPath)}`);
	const primary =
		'cursor-pointer rounded-card bg-accent px-5 py-3 font-semibold text-on-accent transition hover:brightness-90';
	const secondary =
		'cursor-pointer rounded-card border border-line px-5 py-3 font-semibold transition hover:bg-line/30';
	const field = 'w-full rounded-card border border-line bg-surface px-3 py-2 sm:max-w-sm';
</script>

{#if shown}
	<section class="space-y-4 rounded-card border border-line bg-surface p-6" aria-labelledby="rsvp">
		<h2 id="rsvp" class="font-title text-2xl font-bold">Påmelding</h2>

		{#if form?.message}
			<p class="font-semibold text-ink" role="alert">{form.message}</p>
		{/if}

		{#if !panel.signedIn}
			{#if window.open}
				<p>
					<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- query string on the log-in path -->
					<a href={logIn} class="text-accent underline">Logg inn for å melde deg på</a>
				</p>
			{/if}
			{#if window.namesVisible}
				<p>
					<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- query string on the log-in path -->
					<a href={logIn} class="text-accent underline">Logg inn for å se hvem som kommer</a>
				</p>
			{/if}
		{:else}
			{#if panel.mine}
				<p class="font-semibold" role="status">{ownRsvpLabel(window)}</p>
				{#if window.open}
					<form method="POST" action="?/rsvp" use:enhance class="space-y-3">
						<input type="hidden" name="event_id" value={eventId} />
						<label class="flex items-center gap-2">
							<input type="checkbox" name="anonymous" checked={panel.mine.anonymous} />
							Vis meg som anonym for andre deltakere
						</label>
						<button type="submit" class={secondary}>Lagre</button>
					</form>
					<form method="POST" action="?/withdraw" use:enhance>
						<input type="hidden" name="event_id" value={eventId} />
						<button type="submit" class={secondary}>Meld meg av</button>
					</form>
				{/if}
			{:else if window.open}
				<form method="POST" action="?/rsvp" use:enhance class="space-y-3">
					<input type="hidden" name="event_id" value={eventId} />
					{#if panel.needsName}
						<div class="space-y-1">
							<label for="rsvp-name" class="block text-sm text-muted">Navn</label>
							<input
								id="rsvp-name"
								name="name"
								type="text"
								maxlength="100"
								autocomplete="name"
								value={form?.name ?? ''}
								class={field}
							/>
						</div>
					{/if}
					<label class="flex items-center gap-2">
						<input type="checkbox" name="anonymous" />
						Vis meg som anonym for andre deltakere
					</label>
					<button type="submit" class={primary}>Meld meg på</button>
				</form>
			{/if}

			{#if !following}
				<p>
					<a href={resolve('/[forum]', { forum: forumSlug })} class="text-accent underline">
						Følg {forumName}
					</a>
				</p>
			{/if}

			{#if window.namesVisible}
				<AttendeeNames attendees={panel.attendees} />
			{/if}
		{/if}
	</section>
{/if}
