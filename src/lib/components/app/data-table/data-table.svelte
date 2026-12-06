<script module lang="ts">
	import type { Snippet } from 'svelte';

	export interface Column<T> {
		/** Header text; leave out for an actions column. */
		label?: string;
		/** Field the header sorts by when clicked. */
		sort?: string;
		/** Sort descending on the first click, e.g. dates and sizes. */
		descFirst?: boolean;
		/** Grid track from `md` up, e.g. `8rem` or `minmax(0,1fr)`. */
		width: string;
		cell: Snippet<[T]>;
		/** Small screens stack the cells: `hidden` leaves this one and its header out, `end` pins it right (keep those last). */
		mobile?: 'hidden' | 'end';
	}
</script>

<script lang="ts" generics="T, K">
	import SortHeader from '#lib/components/app/sort-header.svelte';
	import type { Selection } from '#lib/selection.svelte.js';
	import * as m from '#lib/paraglide/messages.js';

	interface Props {
		items: T[];
		key: (item: T) => K;
		columns: Column<T>[];
		/** Current order, e.g. `name` or `-name`; needed for sortable columns. */
		order?: string;
		onSort?: (next: string) => void;
		/** Adds row checkboxes backed by this selection. */
		selection?: Selection<K>;
		selectLabel?: (item: T) => string;
		dense?: boolean;
		loading?: boolean;
		loadingRows?: number;
		empty?: string;
	}

	let {
		items,
		key,
		columns,
		order = '',
		onSort,
		selection,
		selectLabel,
		dense = false,
		loading = false,
		loadingRows = 6,
		empty
	}: Props = $props();

	const keys = $derived(items.map(key));
	const template = $derived(
		[...(selection ? ['1.25rem'] : []), ...columns.map((column) => column.width)].join(' ')
	);
	const stacked = $derived(columns.filter((column) => column.mobile !== 'end'));
	const pinned = $derived(columns.filter((column) => column.mobile === 'end'));
	const selectedCount = $derived(selection ? keys.filter((id) => selection.has(id)).length : 0);
</script>

<div class="overflow-hidden rounded-lg border bg-card">
	<div
		class="table-grid flex flex-wrap items-center gap-x-4 gap-y-1 border-b px-4 py-2 text-xs font-medium text-muted-foreground md:gap-4"
		style="--columns: {template}"
	>
		{#if selection}
			<input
				type="checkbox"
				class="size-4 cursor-pointer accent-primary"
				aria-label={m['files.select_all']({})}
				checked={keys.length > 0 && selectedCount === keys.length}
				indeterminate={selectedCount > 0 && selectedCount < keys.length}
				onchange={() => selection.toggleAll(keys)}
			/>
		{/if}
		{#each columns as column, index (index)}
			<div class={['min-w-0', (column.mobile === 'hidden' || !column.sort) && 'max-md:hidden']}>
				{#if column.sort && onSort}
					<SortHeader
						label={column.label ?? ''}
						field={column.sort}
						{order}
						{onSort}
						descFirst={column.descFirst}
					/>
				{:else}
					{column.label ?? ''}
				{/if}
			</div>
		{/each}
	</div>
	{#if loading}
		<div class="animate-pulse divide-y" aria-busy="true" aria-label={m['admin.loading']({})}>
			{#each { length: loadingRows }, index (index)}
				<div class="flex items-center gap-3 px-4 py-3">
					<div class="size-9 shrink-0 rounded-full bg-muted"></div>
					<div class="flex-1 space-y-2">
						<div class="h-4 w-1/3 rounded bg-muted"></div>
						<div class="h-3 w-1/2 rounded bg-muted"></div>
					</div>
				</div>
			{/each}
		</div>
	{:else if items.length === 0 && empty}
		<p class="py-10 text-center text-muted-foreground">{empty}</p>
	{:else}
		<ul class="divide-y">
			{#each items as item (key(item))}
				{@const id = key(item)}
				{@const active = selection?.has(id) ?? false}
				<li
					class={[
						'table-grid flex items-start gap-3 px-4 text-sm transition-colors md:items-center md:gap-4',
						dense ? 'py-1.5' : 'py-3',
						active && 'bg-primary/5'
					]}
					style="--columns: {template}"
				>
					{#if selection}
						<input
							type="checkbox"
							class="mt-2 size-4 shrink-0 cursor-pointer accent-primary md:mt-0"
							aria-label={selectLabel?.(item)}
							checked={active}
							onclick={(event) => selection.toggle(id, keys, event.shiftKey)}
						/>
					{/if}
					<div class="flex min-w-0 flex-1 flex-col gap-2 md:contents">
						{#each stacked as column, index (index)}
							<div class={['min-w-0', column.mobile === 'hidden' && 'max-md:hidden']}>
								{@render column.cell(item)}
							</div>
						{/each}
					</div>
					{#each pinned as column, index (index)}
						<div class="shrink-0">{@render column.cell(item)}</div>
					{/each}
				</li>
			{/each}
		</ul>
	{/if}
</div>

<style>
	@media (min-width: 48rem) {
		.table-grid {
			display: grid;
			grid-template-columns: var(--columns);
		}
	}
</style>
