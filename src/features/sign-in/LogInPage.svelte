<script lang="ts">
	import { enhance } from '$app/forms';
	import Turnstile from '#shared/turnstile/Turnstile.svelte';
	import type { RequestResult } from './types';

	let {
		next,
		siteKey,
		result,
		email = ''
	}: {
		/** Where to go after signing in (checked again on the server). */
		next: string;
		/** Turnstile site key. */
		siteKey: string;
		/** Outcome of the last request, if any. */
		result?: RequestResult;
		email?: string;
	} = $props();

	const errors: Partial<Record<RequestResult, string>> = {
		invalid_email: 'Skriv inn en gyldig e-postadresse.',
		rate_limited: 'Vent litt før du ber om en ny lenke.',
		bot_check_failed: 'Vi klarte ikke å bekrefte at du er et menneske. Prøv igjen.'
	};
	let turnstile: { reset: () => void } | undefined = $state();
	const error = $derived(result ? errors[result] : undefined);
</script>

<svelte:head>
	<title>Logg inn · MøtOpp</title>
</svelte:head>

<section class="mx-auto max-w-md space-y-6">
	{#if result === 'sent'}
		<h1 class="font-title text-3xl font-bold">Sjekk e-posten din</h1>
		<p class="text-muted">
			Vi har sendt deg en lenke for å logge inn. Lenken kan bare brukes én gang og utløper om en
			time. Finner du den ikke, se i søppelpost.
		</p>
	{:else}
		<div class="space-y-3">
			<h1 class="font-title text-3xl font-bold">Logg inn</h1>
			<p class="text-muted">
				Skriv inn e-postadressen din, så sender vi deg en lenke for å logge inn. Ingen passord.
			</p>
		</div>

		<noscript><p class="font-semibold" role="alert">Innlogging krever JavaScript.</p></noscript>
		<form
			method="POST"
			use:enhance={() =>
				async ({ update }) => {
					await update();
					// The token was spent by this submit.
					turnstile?.reset();
				}}
			class="space-y-4"
			novalidate
		>
			<input type="hidden" name="next" value={next} />
			<div class="space-y-2">
				<label for="email" class="block font-semibold">E-postadresse</label>
				<input
					id="email"
					name="email"
					type="email"
					autocomplete="email"
					required
					defaultValue={email}
					aria-invalid={error ? 'true' : undefined}
					aria-describedby={error ? 'email-error' : undefined}
					class="w-full rounded-card border border-line bg-surface px-4 py-3 text-ink"
				/>
				{#if error}
					<p id="email-error" class="font-semibold text-red-700" role="alert">{error}</p>
				{/if}
			</div>
			<Turnstile bind:this={turnstile} {siteKey} />
			<button
				type="submit"
				class="w-full cursor-pointer rounded-card bg-accent px-5 py-3 font-semibold text-on-accent transition hover:brightness-90 sm:w-auto"
			>
				Send meg en lenke
			</button>
		</form>
	{/if}
</section>
