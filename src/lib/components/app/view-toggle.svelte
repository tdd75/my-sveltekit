<script lang="ts">
	import { LayoutGrid, List } from '@lucide/svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as m from '#lib/paraglide/messages.js';

	export type View = 'grid' | 'list';

	let { view, onSelect }: { view: View; onSelect: (view: View) => void } = $props();
</script>

<!-- One button that flips on phones, both choices side by side on wider screens. -->
<Button
	variant="outline"
	size="icon"
	class="sm:hidden"
	aria-label={view === 'grid' ? m['files.view_list']({}) : m['files.view_grid']({})}
	onclick={() => onSelect(view === 'grid' ? 'list' : 'grid')}
>
	{#if view === 'grid'}
		<List class="size-4" />
	{:else}
		<LayoutGrid class="size-4" />
	{/if}
</Button>
<div class="hidden rounded-md border sm:flex">
	<Button
		variant={view === 'grid' ? 'secondary' : 'ghost'}
		size="icon"
		aria-label={m['files.view_grid']({})}
		onclick={() => onSelect('grid')}
	>
		<LayoutGrid class="size-4" />
	</Button>
	<Button
		variant={view === 'list' ? 'secondary' : 'ghost'}
		size="icon"
		aria-label={m['files.view_list']({})}
		onclick={() => onSelect('list')}
	>
		<List class="size-4" />
	</Button>
</div>
