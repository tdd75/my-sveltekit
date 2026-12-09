<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { StoredFile } from '#lib/services/file.js';
	import { player } from '#lib/stores/player.svelte.js';
	import { swipe, swipeDirection } from '#lib/swipe.js';

	/**
	 * Swipe between tracks with the previous and next ones laid out beside the current,
	 * so they slide into place while dragging.
	 */
	let {
		slide,
		gap = 0,
		class: classes = ''
	}: { slide: Snippet<[StoredFile]>; gap?: number; class?: string } = $props();

	let width = $state(0);
	let offset = $state(0);
	let settling = $state(false);
	let animate = $state(false);

	const track = $derived(player.track);
	const before = $derived(player.before);
	const after = $derived(player.upNext);

	function onMove(dx: number) {
		if (settling) return;
		animate = false;
		// Resist when there is nothing on that side.
		offset = (dx > 0 && !before) || (dx < 0 && !after) ? dx / 4 : dx;
	}

	function onEnd(dx: number, _dy: number, _axis: unknown, velocity: number) {
		const step = swipeDirection(dx, velocity);
		const target = step === 1 ? before : step === -1 ? after : null;
		settling = true;
		animate = true;
		offset = target ? step * (width + gap) : 0;
		setTimeout(() => {
			// The neighbour is now in the middle; swapping tracks without animation keeps it there.
			animate = false;
			if (target) {
				if (step === 1) player.skipBack();
				else player.next();
			}
			settling = false;
			offset = 0;
		}, 250);
	}
</script>

{#if track}
	<div
		class="relative touch-pan-y overflow-hidden {classes}"
		bind:clientWidth={width}
		use:swipe={{ axis: 'x', onMove, onEnd }}
	>
		<div
			class="relative {animate ? 'transition-transform duration-250 ease-out' : ''}"
			style:transform="translateX({offset}px)"
		>
			{#if before}
				<div
					class="absolute inset-y-0 w-full"
					style:right="calc(100% + {gap}px)"
					aria-hidden="true"
				>
					{@render slide(before)}
				</div>
			{/if}
			{@render slide(track)}
			{#if after}
				<div class="absolute inset-y-0 w-full" style:left="calc(100% + {gap}px)" aria-hidden="true">
					{@render slide(after)}
				</div>
			{/if}
		</div>
	</div>
{/if}
