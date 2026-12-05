<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';

	let {
		tokenHash,
		next,
		invalid,
		rateLimited = false,
		heading = 'Logg inn på MøtOpp',
		buttonLabel = 'Logg inn',
		join = false,
		body = 'Trykk på knappen for å fullføre innloggingen.'
	}: {
		/** From the sign-in link; sent back only when the visitor presses the button. */
		tokenHash: string;
		next: string;
		/** The link was used, expired or tampered with. */
		invalid: boolean;
		/** Auth refused for its rate limit: the link is still good, try again shortly. */
		rateLimited?: boolean;
		/** Replaces the sign-in heading, e.g. when the link also confirms a membership. */
		heading?: string;
		buttonLabel?: string;
		/** Sent back so the action knows the page promised a membership. */
		join?: boolean;
		/** Replaces the explanation above the button. */
		body?: string;
	} = $props();
</script>

<svelte:head>
	<title>{invalid ? 'Ugyldig lenke' : buttonLabel} · MøtOpp</title>
	<!-- The URL carries a one-time token: send only the origin as Referer, never the URL.
	     Not no-referrer: Chrome then sends "Origin: null" on later POSTs from this document
	     (it keeps the policy after client-side navigation) and the CSRF check rejects them. -->
	<meta name="referrer" content="strict-origin" />
	<meta name="robots" content="noindex" />
</svelte:head>

<section class="mx-auto max-w-md space-y-6">
	{#if invalid}
		<h1 class="font-title text-3xl font-bold">Lenken er ugyldig eller utløpt</h1>
		<p class="text-muted">
			En lenke kan bare brukes én gang og utløper etter en time. Be om en ny, så får du den på
			e-post.
		</p>
		<a href={resolve('/log-in')} class="inline-block font-semibold text-accent underline">
			Send meg en ny lenke
		</a>
	{:else}
		<div class="space-y-3">
			<h1 class="font-title text-3xl font-bold">{heading}</h1>
			<p class="text-muted">{body}</p>
		</div>
		{#if rateLimited}
			<p role="alert" class="font-semibold text-red-700">Vent litt og trykk på knappen igjen.</p>
		{/if}
		<!-- Signing in on a button press (POST) means mail scanners that open the link
		     cannot use it up. -->
		<form method="POST" use:enhance>
			<input type="hidden" name="token_hash" value={tokenHash} />
			<input type="hidden" name="next" value={next} />
			{#if join}<input type="hidden" name="join" value="1" />{/if}
			<button
				type="submit"
				class="w-full cursor-pointer rounded-card bg-accent px-5 py-3 font-semibold text-on-accent transition hover:brightness-90 sm:w-auto"
			>
				{buttonLabel}
			</button>
		</form>
	{/if}
</section>
