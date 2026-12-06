<script lang="ts">
	import { onMount } from 'svelte';
	import { preloadTurnstile } from '#lib/services/turnstile.js';

	let { children } = $props();

	onMount(preloadTurnstile);
</script>

{@render children()}
