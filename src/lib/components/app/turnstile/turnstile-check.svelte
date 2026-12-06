<script lang="ts">
	import {
		mountTurnstile,
		turnstileEnabled,
		type TurnstileAction
	} from '#lib/services/turnstile.js';

	let { action }: { action: TurnstileAction } = $props();
</script>

{#if turnstileEnabled}
	<div class="min-h-[65px] w-full" {@attach (node) => mountTurnstile(node, action)}></div>
{/if}
