<script lang="ts">
	import { ArrowDown, ArrowUp, ChevronsUpDown } from '@lucide/svelte';

	interface Props {
		label: string;
		field: string;
		/** Current order, e.g. `name` or `-name` for descending; empty when unsorted. */
		order: string;
		onSort: (next: string) => void;
		/** Sort descending on the first click, e.g. dates and sizes; the third click clears the sort. */
		descFirst?: boolean;
	}

	let { label, field, order, onSort, descFirst = false }: Props = $props();

	const active = $derived(order === field || order === `-${field}`);
	const desc = $derived(order.startsWith('-'));

	function toggle() {
		const first = descFirst ? `-${field}` : field;
		if (!active) onSort(first);
		else if (order === first) onSort(desc ? field : `-${field}`);
		else onSort('');
	}
</script>

<button
	type="button"
	class="group -ml-1 flex w-fit items-center gap-1 rounded px-1 py-0.5 text-left hover:bg-accent hover:text-foreground {active
		? 'text-foreground'
		: ''}"
	aria-pressed={active}
	onclick={toggle}
>
	{label}
	{#if active && desc}
		<ArrowDown class="size-3.5" />
	{:else if active}
		<ArrowUp class="size-3.5" />
	{:else}
		<ChevronsUpDown class="size-3.5 opacity-0 transition-opacity group-hover:opacity-60" />
	{/if}
</button>
