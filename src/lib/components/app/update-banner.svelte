<script lang="ts">
	import { updated } from '$app/state';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as m from '#lib/paraglide/messages.js';
</script>

{#if updated.current}
	<!-- pointer-events-auto keeps it clickable while a dialog blocks the rest of the page. -->
	<div
		class="pointer-events-auto fixed bottom-4 left-1/2 z-[70] flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-3 rounded-full border bg-background py-1.5 pr-1.5 pl-4 shadow-lg"
		role="status"
	>
		<p class="text-sm whitespace-nowrap">{m['app.update_available']({})}</p>
		<Button size="sm" class="rounded-full px-4" onclick={() => location.reload()}>
			{m['app.reload']({})}
		</Button>
	</div>
{/if}
