<!-- Phones only: wide screens dock the player beside the page instead. -->
<script lang="ts">
	import { Dialog } from 'bits-ui';
	import { player, titleOf } from '#lib/stores/player.svelte.js';
	import { swipe, swipeDirection } from '#lib/swipe.js';
	import * as m from '#lib/paraglide/messages.js';
	import { ChevronDown, ListMusic, Music } from '@lucide/svelte';
	import SeekBar from './seek-bar.svelte';
	import Transport from './transport.svelte';
	import TrackSwiper from './track-swiper.svelte';
	import type { StoredFile } from '#lib/services/file.js';

	let { open = $bindable(false) }: { open?: boolean } = $props();

	const track = $derived(player.track);

	let offsetY = $state(0);
	let dragging = $state(false);

	$effect(() => {
		if (open) offsetY = 0;
	});

	// Dragging down closes; sideways swipes belong to the track swiper.
	function onMove(_dx: number, dy: number) {
		dragging = true;
		offsetY = Math.max(0, dy);
	}

	function onEnd(_dx: number, dy: number, _axis: unknown, velocity: number) {
		dragging = false;
		if (swipeDirection(dy, velocity, 120) === 1) open = false;
		else offsetY = 0;
	}
</script>

{#snippet artwork(file: StoredFile)}
	<div class="space-y-8 px-6">
		<div
			class="mx-auto flex aspect-square w-full max-w-72 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-2xl"
		>
			<Music class="size-24" />
		</div>
		<div class="min-w-0 text-center">
			<p class="truncate text-lg font-semibold">{titleOf(file)}</p>
			<p
				class="mt-1 truncate text-sm {player.playError && file.id === player.track?.id
					? 'text-destructive'
					: 'text-muted-foreground'}"
			>
				{player.playError && file.id === player.track?.id ? m['media.play_error']({}) : file.name}
			</p>
		</div>
	</div>
{/snippet}

<Dialog.Root bind:open>
	<Dialog.Portal>
		<!-- The sheet covers the page and blocks touch scrolling itself; locking body scroll only costs a reflow. -->
		<Dialog.Content forceMount preventScroll={false}>
			{#snippet child({ props, open: visible })}
				<!-- Stays mounted off-screen so opening is a plain transform transition with nothing to build. -->
				<div
					{...props}
					class="fixed inset-0 z-50 flex touch-none flex-col overflow-hidden bg-background pt-[max(0.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] will-change-transform outline-none select-none {visible
						? ''
						: 'invisible translate-y-full'} {dragging
						? ''
						: 'transition-[translate,transform,visibility] duration-350 ease-[cubic-bezier(0.2,0.8,0.2,1)]'}"
					style:transform={offsetY ? `translateY(${offsetY}px)` : undefined}
					inert={!visible}
					use:swipe={{ axis: 'y', onMove, onEnd }}
				>
					<div
						class="pointer-events-none absolute inset-x-0 top-0 h-2/3 bg-linear-to-b from-primary/15 to-transparent"
						aria-hidden="true"
					></div>

					<span class="relative mx-auto mb-1 h-1 w-10 rounded-full bg-muted" aria-hidden="true"
					></span>
					<div class="relative flex items-center justify-between px-6">
						<Dialog.Close
							class="flex size-10 items-center justify-center rounded-full hover:bg-accent"
							aria-label={m['media.minimize']({})}
						>
							<ChevronDown class="size-5" />
						</Dialog.Close>
						<span class="text-xs font-medium tracking-wider text-muted-foreground uppercase">
							{m['media.now_playing']({})}
						</span>
						<a
							href="/user/music"
							class="flex size-10 items-center justify-center rounded-full hover:bg-accent"
							aria-label={m['media.music']({})}
							title={m['media.music']({})}
							onclick={() => (open = false)}
						>
							<ListMusic class="size-5" />
						</a>
					</div>

					{#if track}
						<div class="relative flex min-h-0 flex-1 flex-col justify-center gap-8 px-6 py-6">
							<Dialog.Title class="sr-only">{titleOf(track)}</Dialog.Title>
							<TrackSwiper slide={artwork} class="-mx-6" />
							<div class="space-y-4">
								<SeekBar class="flex" />
								<Transport large />
							</div>
						</div>
					{/if}
				</div>
			{/snippet}
		</Dialog.Content>
	</Dialog.Portal>
</Dialog.Root>
