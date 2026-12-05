<script lang="ts">
	// Cloudflare Turnstile widget. Place it inside the <form>: the script adds a hidden
	// `cf-turnstile-response` field that is posted with the form.
	let { siteKey }: { siteKey: string } = $props();
</script>

<svelte:head>
	<script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer></script>
</svelte:head>

<div class="cf-turnstile" data-sitekey={siteKey} data-language="nb"></div>
