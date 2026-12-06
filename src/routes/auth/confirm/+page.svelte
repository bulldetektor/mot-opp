<script lang="ts">
	import { ConfirmPage } from '#features/sign-in';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<ConfirmPage
	tokenHash={data.tokenHash}
	next={data.next}
	invalid={!data.tokenHash || form?.invalid === true}
	rateLimited={form?.rateLimited === true}
	heading={data.heading}
	buttonLabel={data.buttonLabel}
	body={data.body}
	join={data.join}
/>
