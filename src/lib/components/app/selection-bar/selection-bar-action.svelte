<script lang="ts">
	import type { Component } from 'svelte';

	interface Props {
		label: string;
		// eslint-disable-next-line @typescript-eslint/no-explicit-any
		icon: Component<any>;
		danger?: boolean;
		disabled?: boolean;
		onclick: (event: MouseEvent) => void;
	}

	let { label, icon: Icon, danger = false, disabled = false, onclick }: Props = $props();
</script>

<button
	type="button"
	class="flex h-9 shrink-0 items-center gap-2 rounded-xl px-2.5 text-sm font-medium transition-colors disabled:pointer-events-none disabled:opacity-40 {danger
		? 'text-destructive hover:bg-destructive/10'
		: 'hover:bg-accent hover:text-accent-foreground'}"
	aria-label={label}
	title={label}
	{disabled}
	{onclick}
>
	<Icon class="size-4" />
	<span class="hidden md:inline">{label}</span>
</button>
