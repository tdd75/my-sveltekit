<script lang="ts">
	import { updated } from '$app/state';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as m from '#lib/paraglide/messages.js';
	import { RefreshCw, X } from '@lucide/svelte';

	let dismissed = $state(false);
</script>

{#if updated.current && !dismissed}
	<div
		class="fixed bottom-4 left-1/2 z-[70] flex w-[calc(100vw-2rem)] max-w-md -translate-x-1/2 items-center gap-3 rounded-lg border bg-background p-3 shadow-lg"
		role="status"
	>
		<RefreshCw class="size-5 shrink-0 text-primary" />
		<p class="flex-1 text-sm">{m['app.update_available']({})}</p>
		<Button size="sm" onclick={() => location.reload()}>{m['app.reload']({})}</Button>
		<Button
			variant="ghost"
			size="icon"
			aria-label={m['files.close']({})}
			onclick={() => (dismissed = true)}
		>
			<X class="size-4" />
		</Button>
	</div>
{/if}
