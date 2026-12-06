<script lang="ts">
	import type { Snippet } from 'svelte';
	import { Dialog } from 'bits-ui';
	import { X } from '@lucide/svelte';
	import * as m from '#lib/paraglide/messages.js';

	let { title, description, actions }: { title: string; description: string; actions?: Snippet } =
		$props();
</script>

<div class="flex items-center justify-between gap-4 border-b px-4 py-3 sm:px-6 sm:py-4">
	<div class="min-w-0">
		<h2 class="text-lg font-semibold sm:text-xl">{title}</h2>
		<p class="mt-0.5 hidden text-sm text-muted-foreground sm:block">{description}</p>
	</div>
	<div class="flex shrink-0 items-center gap-2">
		{@render actions?.()}
		<Dialog.Close
			class="flex size-9 items-center justify-center rounded-md hover:bg-accent"
			aria-label={m['files.close']({})}
		>
			<X class="size-5" />
		</Dialog.Close>
	</div>
</div>
