<script lang="ts">
	import { fly } from 'svelte/transition';
	import { player, titleOf } from '#lib/stores/player.svelte.js';
	import { swipe, swipeDirection } from '#lib/swipe.js';
	import { morph } from '#lib/view-transition.js';
	import * as m from '#lib/paraglide/messages.js';
	import { X } from '@lucide/svelte';
	import LikeButton from './like-button.svelte';
	import TrackArt from './track-art.svelte';
	import NowPlaying from './now-playing.svelte';
	import SeekBar from './seek-bar.svelte';
	import Transport from './transport.svelte';
	import Volume from './volume.svelte';
	import TrackSwiper from './track-swiper.svelte';
	import type { StoredFile } from '#lib/services/file.js';

	let { height = $bindable(0) }: { height?: number } = $props();

	let sheetOpen = $state(false);

	// Swipe up opens the full player; sideways swipes belong to the track swiper.
	function onEnd(_dx: number, dy: number, _axis: unknown, velocity: number) {
		// Wait for the click that follows a mouse drag, or it would close the sheet straight away.
		if (swipeDirection(dy, velocity, 40) === -1) setTimeout(expand);
	}

	const track = $derived(player.track);

	// Wide screens dock the player beside the page; phones get the full-screen sheet.
	function expand() {
		if (window.matchMedia('(min-width: 768px)').matches) morph(() => (player.expanded = true));
		else sheetOpen = true;
	}

	function onBarClick(event: MouseEvent) {
		if ((event.target as Element).closest('button:not([data-expand]), a, input')) return;
		expand();
	}

	$effect(() => {
		localStorage.setItem('media-volume', String(player.volume));
	});

	$effect(() => {
		if (!player.barVisible) sheetOpen = false;
	});
</script>

<audio
	bind:this={player.audio}
	bind:currentTime={player.time}
	bind:duration={player.duration}
	bind:volume={player.volume}
	bind:muted={player.muted}
	onplay={() => (player.playing = true)}
	onpause={() => {
		player.playing = false;
		player.scheduleSave(0);
	}}
	onended={() => player.next(true)}
	onerror={() => player.recoverAudio()}
	preload="metadata"
></audio>

{#snippet info(file: StoredFile)}
	{@const current = file.id === track?.id}
	<span class="flex min-w-0 items-center gap-3">
		<TrackArt {file} class="size-11 rounded-md" name={current ? 'music-art' : undefined} />
		<span class="min-w-0">
			<span
				class="block truncate text-sm font-medium"
				style:view-transition-name={current ? 'music-title' : undefined}
			>
				{titleOf(file)}
			</span>
			<span
				class="block truncate text-xs {current && player.playError
					? 'text-destructive'
					: 'text-muted-foreground'}"
			>
				{current && player.playError ? m['media.play_error']({}) : file.name}
			</span>
		</span>
	</span>
{/snippet}

{#if track && player.barVisible}
	<div
		bind:offsetHeight={height}
		class="fixed inset-x-0 bottom-0 z-40 touch-none border-t {player.docked
			? 'hidden'
			: ''} bg-background/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_16px_-8px_rgb(0_0_0/0.15)] backdrop-blur"
		style:view-transition-name="music-player"
		transition:fly={{ y: 80, duration: 200 }}
		use:swipe={{ axis: 'y', onEnd }}
		onclick={onBarClick}
		role="presentation"
	>
		<div
			class="app-container grid grid-cols-[1fr_auto] items-center gap-x-4 py-3 md:grid-cols-[1fr_minmax(0,2fr)_1fr]"
		>
			<button data-expand class="min-w-0 text-left" aria-label={m['media.now_playing']({})}>
				<TrackSwiper slide={info} gap={16} />
			</button>

			<div class="flex flex-col items-center gap-1">
				<div class="flex items-center gap-1 sm:gap-2">
					<Transport />
					<button
						class="flex size-9 items-center justify-center rounded-full text-muted-foreground hover:bg-accent hover:text-foreground md:hidden"
						aria-label={m['media.close']({})}
						onclick={() => player.stopMusic()}
					>
						<X class="size-4" />
					</button>
				</div>
				<SeekBar class="hidden md:flex" />
			</div>

			<div class="hidden items-center justify-end gap-2 md:flex">
				<LikeButton fileId={track.id} class="size-8" iconClass="size-4" />
				<Volume class="flex w-32" />
				<button
					class="ml-2 flex size-8 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-accent hover:text-foreground"
					aria-label={m['media.close']({})}
					title={m['media.close']({})}
					onclick={() => player.stopMusic()}
				>
					<X class="size-4" />
				</button>
			</div>
		</div>
		<SeekBar class="app-container -mt-2 flex pb-1 md:hidden" />
	</div>
{/if}

<NowPlaying bind:open={sheetOpen} />
