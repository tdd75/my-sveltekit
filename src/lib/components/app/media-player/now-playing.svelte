<!-- A full-screen sheet on phones, a centered card on wider screens. -->
<script lang="ts">
	import { Dialog } from 'bits-ui';
	import { player, titleOf } from '#lib/stores/player.svelte.js';
	import { swipe, swipeDirection } from '#lib/swipe.js';
	import * as m from '#lib/paraglide/messages.js';
	import { ChevronDown, ListPlus, X } from '@lucide/svelte';
	import AddToPlaylistDialog from '../add-to-playlist-dialog.svelte';
	import LikeButton from './like-button.svelte';
	import TrackMenu from './track-menu.svelte';
	import TrackArt from './track-art.svelte';
	import SeekBar from './seek-bar.svelte';
	import Transport from './transport.svelte';
	import TrackSwiper from './track-swiper.svelte';
	import Volume from './volume.svelte';
	import type { StoredFile } from '#lib/services/file.js';

	let { open = $bindable(false) }: { open?: boolean } = $props();

	const track = $derived(player.track);

	let offsetY = $state(0);
	let dragging = $state(false);
	let addingToPlaylist = $state(false);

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
	<div class="px-6 sm:px-10">
		<!-- Fills the width, but shrinks on short screens so the controls below still fit. -->
		<div
			class="mx-auto w-full max-w-[min(36rem,calc(100dvh-24rem))] md:max-w-[min(22rem,calc(100dvh-30rem))]"
		>
			<TrackArt {file} class="aspect-square w-full rounded-2xl shadow-2xl" iconClass="size-24" />
		</div>
	</div>
{/snippet}

<Dialog.Root bind:open>
	<Dialog.Portal>
		<Dialog.Overlay
			class="fixed inset-0 z-50 hidden bg-black/60 backdrop-blur-sm data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0 md:block"
		/>
		<!-- The sheet covers the page and blocks touch scrolling itself; locking body scroll only costs a reflow. -->
		<Dialog.Content forceMount preventScroll={false}>
			{#snippet child({ props, open: visible })}
				<!-- Stays mounted off-screen so opening is a plain transform transition with nothing to build. -->
				<div
					{...props}
					class="fixed inset-0 z-50 flex touch-none flex-col overflow-hidden bg-background pt-[max(0.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] will-change-transform outline-none select-none md:m-auto md:h-fit md:max-h-[calc(100dvh-3rem)] md:w-[26rem] md:rounded-3xl md:border md:pt-2 md:pb-2 md:shadow-2xl {visible
						? ''
						: 'invisible translate-y-full md:translate-y-0 md:scale-95 md:opacity-0'} {dragging
						? ''
						: 'transition-[translate,transform,scale,opacity,visibility] duration-350 ease-[cubic-bezier(0.2,0.8,0.2,1)]'}"
					style:transform={offsetY ? `translateY(${offsetY}px)` : undefined}
					inert={!visible}
					use:swipe={{ axis: 'y', onMove, onEnd }}
				>
					<div
						class="pointer-events-none absolute inset-x-0 top-0 h-2/3 bg-linear-to-b from-primary/15 to-transparent"
						aria-hidden="true"
					></div>

					<span
						class="relative mx-auto mb-1 h-1 w-10 rounded-full bg-muted md:hidden"
						aria-hidden="true"
					></span>
					<div class="relative flex items-center justify-between px-5">
						<Dialog.Close
							class="flex size-10 items-center justify-center rounded-full hover:bg-accent"
							aria-label={m['media.minimize']({})}
						>
							<ChevronDown class="size-5" />
						</Dialog.Close>
						<span class="text-xs font-medium tracking-wider text-muted-foreground uppercase">
							{m['media.now_playing']({})}
						</span>
						<div class="flex items-center">
							{#if track}
								<TrackMenu
									file={track}
									class="size-10"
									onDeleted={() => {
										if (!player.track) open = false;
									}}
								/>
							{/if}
							<button
								class="hidden size-10 items-center justify-center rounded-full text-muted-foreground hover:bg-accent hover:text-foreground md:flex"
								aria-label={m['media.close']({})}
								title={m['media.close']({})}
								onclick={() => {
									open = false;
									player.stopMusic();
								}}
							>
								<X class="size-4" />
							</button>
						</div>
					</div>

					{#if track}
						<div
							class="relative flex min-h-0 flex-1 flex-col justify-center gap-7 px-6 py-6 sm:px-10 md:gap-6 md:px-8"
						>
							<Dialog.Title class="sr-only">{titleOf(track)}</Dialog.Title>
							<TrackSwiper slide={artwork} class="-mx-6 sm:-mx-10 md:-mx-8" />
							<div
								class="mx-auto w-full max-w-[min(36rem,calc(100dvh-24rem))] min-w-[min(100%,20rem)] space-y-4 md:max-w-none"
							>
								<div class="flex items-center gap-1">
									<div class="min-w-0 flex-1 pr-2">
										<p class="truncate text-xl font-semibold sm:text-2xl md:text-xl">
											{titleOf(track)}
										</p>
										<p
											class="mt-0.5 truncate text-sm {player.playError
												? 'text-destructive'
												: 'text-muted-foreground'}"
										>
											{player.playError ? m['media.play_error']({}) : track.name}
										</p>
									</div>
									<button
										class="flex size-11 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
										aria-label={m['media.add_to_playlist']({})}
										title={m['media.add_to_playlist']({})}
										onclick={() => (addingToPlaylist = true)}
									>
										<ListPlus class="size-6" />
									</button>
									<LikeButton fileId={track.id} class="size-11" iconClass="size-6" />
								</div>
								<SeekBar stacked />
								<Transport large />
								<Volume class="mx-auto hidden w-48 md:flex" />
							</div>
						</div>
					{/if}
				</div>
			{/snippet}
		</Dialog.Content>
	</Dialog.Portal>
</Dialog.Root>

{#if track}
	<AddToPlaylistDialog bind:open={addingToPlaylist} fileIds={[track.id]} />
{/if}
