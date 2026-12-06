<script lang="ts">
	import type { Component } from 'svelte';

	interface Props {
		label: string;
		// eslint-disable-next-line @typescript-eslint/no-explicit-any
		icon: Component<any>;
		danger?: boolean;
		/** Leaves the action out when it does not apply to the selection. */
		hidden?: boolean;
		onclick: (event: MouseEvent) => void;
	}

	let { label, icon: Icon, danger = false, hidden = false, onclick }: Props = $props();
</script>

{#if !hidden}
	<button
		type="button"
		class="flex h-9 shrink-0 items-center gap-2 rounded-xl px-2.5 text-sm font-medium transition-colors {danger
			? 'text-destructive hover:bg-destructive/10'
			: 'hover:bg-accent hover:text-accent-foreground'}"
		aria-label={label}
		title={label}
		{onclick}
	>
		<Icon class="size-4" />
		<span class="hidden md:inline">{label}</span>
	</button>
{/if}
