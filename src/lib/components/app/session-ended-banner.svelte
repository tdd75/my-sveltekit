<script lang="ts">
	import { authService } from '#lib/services/auth.js';
	import { session } from '#lib/stores/session.svelte.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as m from '#lib/paraglide/messages.js';
	import { LogIn } from '@lucide/svelte';
</script>

{#if session.ended}
	<div
		class="fixed bottom-4 left-1/2 z-[70] flex w-[calc(100vw-2rem)] max-w-md -translate-x-1/2 items-center gap-3 rounded-lg border bg-background p-3 shadow-lg"
		role="alert"
	>
		<LogIn class="size-5 shrink-0 text-primary" />
		<p class="flex-1 text-sm">{m['session.ended']({})}</p>
		<Button size="sm" onclick={() => authService.logout()}>{m['session.sign_in_again']({})}</Button>
	</div>
{/if}
