<script lang="ts">
	import type { Snippet } from 'svelte';
	import { fly } from 'svelte/transition';
	import * as m from '#lib/paraglide/messages.js';
	import { X } from '@lucide/svelte';

	interface Props {
		count: number;
		total: number;
		onToggleAll: () => void;
		onClear: () => void;
		children: Snippet;
	}

	let { count, total, onToggleAll, onClear, children }: Props = $props();
</script>

{#if count > 0}
	<div
		class="fixed inset-x-3 bottom-[max(1rem,env(safe-area-inset-bottom))] z-[45] mx-auto mb-(--player-h) flex w-fit max-w-[calc(100vw-1.5rem)] items-center gap-1 overflow-x-auto rounded-2xl border bg-popover p-1.5 text-popover-foreground shadow-2xl"
		role="toolbar"
		aria-label={m['files.selected']({ count })}
		transition:fly={{ y: 24, duration: 180 }}
	>
		<label
			class="flex shrink-0 cursor-pointer items-center gap-2 rounded-xl bg-muted py-1.5 pr-3 pl-2.5 text-sm font-medium"
		>
			<input
				type="checkbox"
				class="size-4 accent-primary"
				aria-label={m['files.select_all']({})}
				checked={count === total}
				indeterminate={count < total}
				onchange={onToggleAll}
			/>
			<span class="tabular-nums">{m['files.selected']({ count })}</span>
		</label>
		<div class="mx-1 h-6 w-px shrink-0 bg-border"></div>
		{@render children()}
		<div class="mx-1 h-6 w-px shrink-0 bg-border"></div>
		<button
			type="button"
			class="flex size-9 shrink-0 items-center justify-center rounded-xl text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
			aria-label={m['files.clear_selection']({})}
			title={m['files.clear_selection']({})}
			onclick={onClear}
		>
			<X class="size-4" />
		</button>
	</div>
{/if}
