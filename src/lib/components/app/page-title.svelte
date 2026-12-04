<script lang="ts">
	import { APP_NAME } from '#lib/index.js';

	/** Most specific part first; empty parts are skipped and the app name always comes last. */
	let { parts = [] }: { parts?: (string | null | undefined)[] } = $props();

	const title = $derived([...parts.filter(Boolean), APP_NAME].join(' · '));
</script>

<svelte:head>
	<title>{title}</title>
</svelte:head>
