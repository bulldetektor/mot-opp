<script lang="ts">
	import { LogInPage } from '#features/sign-in';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<LogInPage next={data.next} siteKey={data.siteKey} result={form?.result} email={form?.email} />
