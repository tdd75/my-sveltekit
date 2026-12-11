<script lang="ts">
	import { DropdownMenu } from 'bits-ui';
	import type { Snippet } from 'svelte';

	// A submenu that lines up with its row: it drops down from the row's top, or rises from its
	// bottom when there is no room below, and opens to the left when there is none on the right.
	let {
		triggerClass,
		contentClass,
		trigger,
		children
	}: { triggerClass: string; contentClass: string; trigger: Snippet; children: Snippet } = $props();

	const GAP = 4;
	const MARGIN = 8;
	let triggerRef = $state<HTMLElement | null>(null);
	let contentRef = $state<HTMLElement | null>(null);
	let side = $state<'right' | 'left'>('right');
	let align = $state<'start' | 'end'>('start');
	let maxHeight = $state<number>();

	$effect(() => {
		if (!triggerRef || !contentRef) return;
		const row = triggerRef.getBoundingClientRect();
		const height = contentRef.scrollHeight;
		const width = contentRef.offsetWidth;
		const below = window.innerHeight - row.top - MARGIN;
		const above = row.bottom - MARGIN;
		align = height <= below || below >= above ? 'start' : 'end';
		maxHeight = Math.floor(align === 'start' ? below : above);
		const right = window.innerWidth - row.right - GAP - MARGIN;
		side = width <= right || right >= row.left - GAP - MARGIN ? 'right' : 'left';
	});
</script>

<DropdownMenu.Sub>
	<DropdownMenu.SubTrigger class={triggerClass} bind:ref={triggerRef}>
		{@render trigger()}
	</DropdownMenu.SubTrigger>
	<DropdownMenu.SubContent
		class="{contentClass} overflow-y-auto"
		bind:ref={contentRef}
		{side}
		{align}
		sideOffset={GAP}
		alignOffset={-5}
		avoidCollisions={false}
		style={maxHeight ? `max-height: ${maxHeight}px` : undefined}
	>
		{@render children()}
	</DropdownMenu.SubContent>
</DropdownMenu.Sub>
