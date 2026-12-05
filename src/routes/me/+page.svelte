<script lang="ts">
	import { ProfilePage } from '#features/edit-profile';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	// After a refused save, keep what the visitor typed instead of the stored values.
	const profile = $derived(
		form?.errors
			? { ...data.profile, name: form.name ?? '', company: form.company || null }
			: data.profile
	);
</script>

<ProfilePage {profile} errors={form?.errors} saved={form?.saved === true} />
