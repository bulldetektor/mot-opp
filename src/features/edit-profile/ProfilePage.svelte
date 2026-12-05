<script lang="ts">
	import { enhance } from '$app/forms';
	import type { Profile } from './types';

	let {
		profile,
		errors = {},
		saved = false
	}: {
		profile: Profile;
		errors?: { name?: string; company?: string };
		saved?: boolean;
	} = $props();

	const field = 'w-full rounded-card border border-line bg-surface px-4 py-3 text-ink';
</script>

<svelte:head>
	<title>Min side · MøtOpp</title>
</svelte:head>

<section class="mx-auto max-w-md space-y-6">
	<h1 class="font-title text-3xl font-bold">Min side</h1>

	<div class="space-y-1">
		<p class="font-semibold">E-postadresse</p>
		<p>{profile.email}</p>
		<p class="text-muted">E-postadressen brukes til innlogging.</p>
	</div>

	<form method="POST" action="?/save" use:enhance class="space-y-4" novalidate>
		<div class="space-y-2">
			<label for="name" class="block font-semibold">Navn</label>
			<input
				id="name"
				name="name"
				type="text"
				autocomplete="name"
				required
				value={profile.name}
				aria-invalid={errors.name ? 'true' : undefined}
				aria-describedby={errors.name ? 'name-error' : undefined}
				class={field}
			/>
			{#if errors.name}
				<p id="name-error" class="font-semibold text-red-700" role="alert">{errors.name}</p>
			{/if}
		</div>
		<div class="space-y-2">
			<label for="company" class="block font-semibold">Firma</label>
			<input
				id="company"
				name="company"
				type="text"
				autocomplete="organization"
				value={profile.company ?? ''}
				aria-invalid={errors.company ? 'true' : undefined}
				aria-describedby={errors.company ? 'company-error' : undefined}
				class={field}
			/>
			{#if errors.company}
				<p id="company-error" class="font-semibold text-red-700" role="alert">{errors.company}</p>
			{/if}
		</div>
		<button
			type="submit"
			class="w-full cursor-pointer rounded-card bg-accent px-5 py-3 font-semibold text-on-accent transition hover:brightness-90 sm:w-auto"
		>
			Lagre
		</button>
		{#if saved}
			<p class="font-semibold" role="status">Lagret.</p>
		{/if}
	</form>
</section>
