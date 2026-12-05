<script lang="ts">
	import { onMount } from 'svelte';

	// Cloudflare Turnstile widget. Place it inside the <form>: Turnstile adds a hidden
	// `cf-turnstile-response` field that is posted with the form. A token is single-use,
	// so call `reset()` (via bind:this) after every submit that stays on the page.
	let { siteKey }: { siteKey: string } = $props();

	type TurnstileApi = {
		render: (el: HTMLElement, options: { sitekey: string; language: string }) => string;
		reset: (widgetId?: string) => void;
		remove: (widgetId?: string) => void;
	};

	let container: HTMLElement;
	let widgetId: string | undefined;

	let apiPromise: Promise<TurnstileApi> | undefined;
	function loadApi(): Promise<TurnstileApi> {
		const existing = (window as unknown as { turnstile?: TurnstileApi }).turnstile;
		if (existing) return Promise.resolve(existing);
		// Shared by every instance and every navigation, so the script is added once.
		apiPromise ??= new Promise((resolve, reject) => {
			const script = document.createElement('script');
			script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
			script.async = true;
			script.onload = () => resolve((window as unknown as { turnstile: TurnstileApi }).turnstile);
			script.onerror = () => {
				apiPromise = undefined;
				reject(new Error('Could not load Turnstile'));
			};
			document.head.appendChild(script);
		});
		return apiPromise;
	}

	/** Gets a fresh token (the old one has been used). */
	export function reset() {
		if (widgetId === undefined) return;
		void loadApi().then((api) => api.reset(widgetId));
	}

	onMount(() => {
		let destroyed = false;
		void loadApi()
			.then((api) => {
				if (destroyed) return;
				widgetId = api.render(container, { sitekey: siteKey, language: 'nb' });
			})
			.catch(() => {
				// Without the script no token is posted and the server answers bot_check_failed.
			});
		return () => {
			destroyed = true;
			if (widgetId !== undefined) {
				const id = widgetId;
				widgetId = undefined;
				void loadApi().then((api) => api.remove(id));
			}
		};
	});
</script>

<div bind:this={container}></div>
