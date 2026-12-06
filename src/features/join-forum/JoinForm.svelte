<script lang="ts">
	import { applyAction, enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import Turnstile from '#shared/turnstile/Turnstile.svelte';
	import type { JoinFormState } from './types';

	let {
		forumName,
		slug,
		source,
		siteKey,
		form
	}: {
		forumName: string;
		slug: string;
		/** Where the visitor came from; sent along and checked again on the server. */
		source: string;
		/** Turnstile site key. */
		siteKey: string;
		/** Outcome of a submit handled by the page itself (no JavaScript). */
		form?: JoinFormState | null;
	} = $props();

	// The form may sit on another page than the action (the forum page), where SvelteKit
	// does not hand the result back as `form`, so in-place submits keep their own copy.
	let submitted: JoinFormState | undefined = $state();
	const current = $derived(submitted ?? form);
	let turnstile: { reset: () => void } | undefined = $state();

	const emailError = $derived(
		current?.errors?.email ??
			(current?.result === 'invalid_email' ? 'Skriv en gyldig e-postadresse.' : undefined)
	);
	const nameError = $derived(current?.errors?.name);
	const consentError = $derived(current?.errors?.consent);
	const formError = $derived(
		current?.result === 'rate_limited'
			? 'Vent litt før du ber om en ny lenke.'
			: current?.result === 'bot_check_failed'
				? 'Vi klarte ikke å bekrefte at du er et menneske. Prøv igjen.'
				: undefined
	);
</script>

{#if current?.result === 'sent'}
	<p class="font-semibold" role="status">
		Sjekk e-posten din. Vi har sendt deg en lenke for å bekrefte.
	</p>
{:else}
	<noscript><p class="font-semibold" role="alert">Påmelding krever JavaScript.</p></noscript>
	<form
		method="POST"
		action="{resolve('/[forum]/join', { forum: slug })}?/join"
		use:enhance={() =>
			async ({ result }) => {
				if (result.type === 'success' || result.type === 'failure') {
					submitted = result.data;
				} else {
					await applyAction(result);
				}
				// The token was spent by this submit.
				turnstile?.reset();
			}}
		class="space-y-4"
		novalidate
	>
		<input type="hidden" name="source" value={source} />
		<div class="space-y-2">
			<label for="join-email" class="block font-semibold">E-post</label>
			<input
				id="join-email"
				name="email"
				type="email"
				autocomplete="email"
				required
				value={current?.email ?? ''}
				aria-invalid={emailError ? 'true' : undefined}
				aria-describedby={emailError ? 'join-email-error' : undefined}
				class="w-full rounded-card border border-line bg-surface px-4 py-3 text-ink"
			/>
			{#if emailError}
				<p id="join-email-error" class="font-semibold text-red-700" role="alert">{emailError}</p>
			{/if}
		</div>
		<div class="space-y-2">
			<label for="join-name" class="block font-semibold">Navn</label>
			<input
				id="join-name"
				name="name"
				type="text"
				autocomplete="name"
				required
				maxlength={100}
				value={current?.name ?? ''}
				aria-invalid={nameError ? 'true' : undefined}
				aria-describedby={nameError ? 'join-name-error' : undefined}
				class="w-full rounded-card border border-line bg-surface px-4 py-3 text-ink"
			/>
			{#if nameError}
				<p id="join-name-error" class="font-semibold text-red-700" role="alert">{nameError}</p>
			{/if}
		</div>
		<div class="space-y-2">
			<label class="flex items-start gap-3">
				<input
					id="join-consent"
					name="consent"
					type="checkbox"
					value="yes"
					aria-invalid={consentError ? 'true' : undefined}
					aria-describedby={consentError ? 'join-consent-error' : undefined}
					class="mt-1 size-5 shrink-0"
				/>
				<span>Ja, jeg vil få e-post om møter i {forumName}.</span>
			</label>
			{#if consentError}
				<p id="join-consent-error" class="font-semibold text-red-700" role="alert">
					{consentError}
				</p>
			{/if}
		</div>
		<Turnstile bind:this={turnstile} {siteKey} />
		{#if formError}
			<p class="font-semibold text-red-700" role="alert">{formError}</p>
		{/if}
		<button
			type="submit"
			class="w-full cursor-pointer rounded-card bg-accent px-5 py-3 font-semibold text-on-accent transition hover:brightness-90 sm:w-auto"
		>
			Bli med
		</button>
	</form>
{/if}
