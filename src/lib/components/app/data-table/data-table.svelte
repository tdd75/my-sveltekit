<script module lang="ts">
	import type { Snippet } from 'svelte';

	export interface Column<T> {
		/** Header text; leave out for an actions column. */
		label?: string;
		/** Field the header sorts by when clicked. */
		sort?: string;
		/** Sort descending on the first click, e.g. dates and sizes. */
		descFirst?: boolean;
		/** Grid track, e.g. `8rem` or `minmax(0,1fr)`; its rem minimum decides when the table fits. */
		width: string;
		cell: Snippet<[T]>;
		/** Too narrow for every column, the first cell takes a line and the rest flow after it: `full` gives this one a line too, `hidden` leaves it and its header out, `end` pins it right (keep those last). Content marked `dt-narrow-only` shows only then. */
		mobile?: 'hidden' | 'end' | 'full';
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
	const id = $props.id();
	// Flexible tracks without a rem minimum count as 10rem.
	const remOf = (width: string) =>
		Number(/^([\d.]+)rem$/.exec(width)?.[1] ?? /^minmax\(([\d.]+)rem/.exec(width)?.[1] ?? 10);
	const tracks = $derived([
		...(selection ? [1.25] : []),
		...columns.map((column) => remOf(column.width))
	]);
	// Tracks, 1rem gaps and 2rem of padding.
	const fitsAt = $derived(tracks.reduce((sum, rem) => sum + rem, 0) + tracks.length - 1 + 2);
	const wideStyle = $derived(
		`<style>@container (min-width: ${fitsAt}rem) {` +
			`#${id} .dt-row { display: grid; grid-template-columns: var(--columns); align-items: center; gap: 1rem; }` +
			`#${id} .dt-stack { display: contents; }` +
			`#${id} .dt-narrow-hidden { display: block; }` +
			`#${id} .dt-narrow-only { display: none; }` +
			`#${id} .dt-check { margin-top: 0; }` +
			`}</style>`
	);
	const stacked = $derived(columns.filter((column) => column.mobile !== 'end'));
	const pinned = $derived(columns.filter((column) => column.mobile === 'end'));
	const selectedCount = $derived(selection ? keys.filter((id) => selection.has(id)).length : 0);
</script>

<div {id} class="@container overflow-hidden rounded-lg border bg-card">
	<!-- eslint-disable-next-line svelte/no-at-html-tags -- built from the column widths above -->
	{@html wideStyle}
	<div
		class="dt-row flex flex-wrap items-center gap-x-4 gap-y-1 border-b px-4 py-2 text-xs font-medium text-muted-foreground"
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
			<div
				class={[
					'min-w-0',
					(column.mobile === 'hidden' || !column.sort) && 'dt-narrow-hidden hidden'
				]}
			>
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
	{#if loading && items.length === 0}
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
		<!-- Keeps the current rows while reloading; dims them only if it takes a moment. -->
		<ul
			class={['divide-y transition-opacity', loading && 'pointer-events-none opacity-60 delay-150']}
			aria-busy={loading}
		>
			{#each items as item (key(item))}
				{@const id = key(item)}
				{@const active = selection?.has(id) ?? false}
				<li
					data-item={id}
					class={[
						'dt-row flex items-start gap-3 px-4 text-sm transition-colors',
						dense ? 'py-1.5' : 'py-3',
						active && 'bg-primary/5'
					]}
					style="--columns: {template}"
				>
					{#if selection}
						<input
							type="checkbox"
							class="dt-check mt-2 size-4 shrink-0 cursor-pointer accent-primary"
							aria-label={selectLabel?.(item)}
							checked={active}
							onclick={(event) => selection.toggle(id, keys, event.shiftKey)}
						/>
					{/if}
					<div class="dt-stack flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-2">
						{#each stacked as column, index (index)}
							<div
								class={[
									'min-w-0',
									(index === 0 || column.mobile === 'full') && 'basis-full',
									column.mobile === 'hidden' && 'dt-narrow-hidden hidden'
								]}
							>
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
