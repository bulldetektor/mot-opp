<script lang="ts">
	import { onDestroy, untrack } from 'svelte';
	import { downscale } from './downscale';

	// Cover image with alt text. A chosen image is scaled down in the browser to at most
	// 1600 px wide before it is posted; the server still checks type and size.

	let {
		coverUrl,
		alt,
		removeChecked,
		coverError,
		altError
	}: {
		coverUrl: string | null;
		alt: string;
		removeChecked: boolean;
		coverError?: string;
		altError?: string;
	} = $props();

	const MAX_WIDTH = 1600;
	const SMALL_WIDTH = 800;
	const field = 'w-full rounded-card border border-line bg-surface px-4 py-3 text-ink';

	let chosenUrl = $state<string | null>(null);
	let preparing = $state(false);
	let remove = $state(untrack(() => removeChecked));
	let naturalWidth = $state(0);

	const previewUrl = $derived(chosenUrl ?? (remove ? null : coverUrl));

	function release() {
		if (chosenUrl) URL.revokeObjectURL(chosenUrl);
		chosenUrl = null;
	}

	async function choose(event: Event & { currentTarget: HTMLInputElement }) {
		const input = event.currentTarget;
		const file = input.files?.[0];
		release();
		naturalWidth = 0;
		if (!file) return;
		preparing = true;
		try {
			const scaled = await downscale(file, MAX_WIDTH);
			if (scaled !== file) {
				const transfer = new DataTransfer();
				transfer.items.add(scaled);
				input.files = transfer.files;
			}
			chosenUrl = URL.createObjectURL(scaled);
			remove = false;
		} finally {
			preparing = false;
		}
	}

	onDestroy(release);
</script>

<fieldset class="space-y-4">
	<legend class="font-semibold">Bilde</legend>

	{#if previewUrl}
		<img
			src={previewUrl}
			alt="Forhåndsvisning av bildet"
			class="max-h-64 w-auto max-w-full rounded-card border border-line"
			onload={(e) => (naturalWidth = (e.currentTarget as HTMLImageElement).naturalWidth)}
		/>
		{#if naturalWidth > 0 && naturalWidth < SMALL_WIDTH}
			<p class="text-sm text-muted" role="status">
				Bildet er lite og kan se uskarpt ut på store skjermer
			</p>
		{/if}
	{/if}

	<div class="space-y-2">
		<label for="cover" class="block">{coverUrl ? 'Bytt bilde' : 'Velg bilde'}</label>
		<p id="cover-hint" class="text-sm text-muted">JPEG, PNG eller WebP, høyst 5 MB.</p>
		<input
			id="cover"
			name="cover"
			type="file"
			accept="image/jpeg,image/png,image/webp"
			onchange={choose}
			aria-invalid={coverError ? 'true' : undefined}
			aria-describedby={coverError ? 'cover-hint cover-error' : 'cover-hint'}
			class="block w-full text-sm"
		/>
		{#if preparing}
			<p class="text-sm text-muted" role="status">Gjør klar bildet …</p>
		{/if}
		{#if coverError}
			<p id="cover-error" class="font-semibold text-red-700" role="alert">{coverError}</p>
		{/if}
	</div>

	{#if coverUrl && !chosenUrl}
		<label class="flex items-center gap-2">
			<input type="checkbox" name="remove_cover" value="yes" bind:checked={remove} />
			Fjern bildet
		</label>
	{/if}

	<div class="space-y-2">
		<label for="cover_alt" class="block font-semibold">Beskrivelse av bildet</label>
		<p id="cover_alt-hint" class="text-sm text-muted">
			Kort tekst for dem som ikke ser bildet. Påkrevd når møtet har bilde.
		</p>
		<input
			id="cover_alt"
			name="cover_alt"
			type="text"
			value={alt}
			aria-invalid={altError ? 'true' : undefined}
			aria-describedby={altError ? 'cover_alt-hint cover_alt-error' : 'cover_alt-hint'}
			class={field}
		/>
		{#if altError}
			<p id="cover_alt-error" class="font-semibold text-red-700" role="alert">{altError}</p>
		{/if}
	</div>
</fieldset>
