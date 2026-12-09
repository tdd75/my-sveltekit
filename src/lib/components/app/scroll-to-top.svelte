<script lang="ts">
	import { fly } from 'svelte/transition';
	import { ArrowUp } from '@lucide/svelte';
	import * as m from '#lib/paraglide/messages.js';
	import { cn } from '#lib/utils.js';

	interface Props {
		/** Sits above a bottom toolbar such as the selection bar. */
		raised?: boolean;
	}

	let { raised = false }: Props = $props();

	let scrollY = $state(0);
	let innerHeight = $state(0);
	const visible = $derived(scrollY > innerHeight);

	function toTop() {
		const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
	}
</script>

<svelte:window bind:scrollY bind:innerHeight />

{#if visible}
	<button
		type="button"
		class={cn(
			'fixed right-4 z-40 mb-(--player-h) flex size-11 cursor-pointer items-center justify-center rounded-full border bg-popover text-popover-foreground shadow-lg transition-[bottom,background-color] hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:right-6',
			raised
				? 'bottom-[calc(max(1rem,env(safe-area-inset-bottom))+4.5rem)]'
				: 'bottom-[max(1rem,env(safe-area-inset-bottom))]'
		)}
		aria-label={m['nav.scroll_to_top']({})}
		title={m['nav.scroll_to_top']({})}
		onclick={toTop}
		transition:fly={{ y: 16, duration: 150 }}
	>
		<ArrowUp class="size-5" />
	</button>
{/if}
