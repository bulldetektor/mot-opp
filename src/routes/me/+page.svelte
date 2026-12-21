<script lang="ts">
	import { ForumSwitches } from '#features/follow-forum';
	import { ProfilePage } from '#features/edit-profile';
	import { MyRsvps } from '#features/my-rsvps';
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

<section class="mx-auto mt-10 max-w-md space-y-4">
	<h2 class="font-title text-xl font-bold">Forum</h2>
	<ForumSwitches forums={data.forums} />
</section>

<MyRsvps upcoming={data.myRsvps.upcoming} past={data.myRsvps.past} />
