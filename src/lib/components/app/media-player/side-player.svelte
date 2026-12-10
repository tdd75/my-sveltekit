<script lang="ts">
	import { player, titleOf } from '#lib/stores/player.svelte.js';
	import { morph } from '#lib/view-transition.js';
	import * as m from '#lib/paraglide/messages.js';
	import { ChevronDown, ListPlus, X } from '@lucide/svelte';
	import AddToPlaylistDialog from '../add-to-playlist-dialog.svelte';
	import LikeButton from './like-button.svelte';
	import TrackMenu from './track-menu.svelte';
	import TrackArt from './track-art.svelte';
	import SeekBar from './seek-bar.svelte';
	import Transport from './transport.svelte';
	import Volume from './volume.svelte';

	const track = $derived(player.track);
	let addingToPlaylist = $state(false);

	// Runs from below the navigation to the bottom of the window, growing as the navigation scrolls away.
	let aside = $state<HTMLElement>();
	let height = $state(0);

	function fit() {
		if (!aside) return;
		height = window.innerHeight - Math.max(aside.getBoundingClientRect().top, 0);
	}

	$effect(() => {
		if (aside) fit();
	});
</script>

<svelte:window onscroll={fit} onresize={fit} />

{#if player.docked && track}
	<aside
		bind:this={aside}
		class="sticky top-0 hidden w-[clamp(360px,40%,520px)] shrink-0 flex-col overflow-hidden border-x bg-background md:flex"
		style:height="{height}px"
		style:view-transition-name="music-player"
		aria-label={m['media.now_playing']({})}
	>
		<div
			class="pointer-events-none absolute inset-x-0 top-0 h-2/3 bg-linear-to-b from-primary/15 to-transparent"
			aria-hidden="true"
		></div>
		<div class="relative flex h-16 shrink-0 items-center justify-between px-4">
			<button
				class="flex size-9 items-center justify-center rounded-full hover:bg-accent"
				aria-label={m['media.minimize']({})}
				title={m['media.minimize']({})}
				onclick={() => morph(() => (player.expanded = false))}
			>
				<ChevronDown class="size-5" />
			</button>
			<span
				class="absolute left-1/2 -translate-x-1/2 text-xs font-medium tracking-wider text-muted-foreground uppercase"
			>
				{m['media.now_playing']({})}
			</span>
			<div class="flex items-center gap-1">
				<TrackMenu file={track} />
				<button
					class="flex size-9 items-center justify-center rounded-full text-muted-foreground hover:bg-accent hover:text-foreground"
					aria-label={m['media.close']({})}
					title={m['media.close']({})}
					onclick={() => morph(() => player.stopMusic())}
				>
					<X class="size-4" />
				</button>
			</div>
		</div>

		<div
			class="relative flex min-h-0 flex-1 flex-col justify-center gap-8 overflow-y-auto px-8 pb-8"
		>
			<div class="mx-auto w-full max-w-80">
				<TrackArt
					file={track}
					class="aspect-square w-full rounded-2xl shadow-2xl"
					iconClass="size-24"
					name="music-art"
				/>
			</div>
			<div class="flex items-center gap-2">
				<button
					class="flex size-9 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-accent hover:text-foreground"
					aria-label={m['media.add_to_playlist']({})}
					title={m['media.add_to_playlist']({})}
					onclick={() => (addingToPlaylist = true)}
				>
					<ListPlus class="size-5" />
				</button>
				<div class="min-w-0 flex-1 text-center">
					<h2 class="truncate text-xl font-semibold" style:view-transition-name="music-title">
						{titleOf(track)}
					</h2>
					<p
						class="mt-1 truncate text-sm {player.playError
							? 'text-destructive'
							: 'text-muted-foreground'}"
					>
						{player.playError ? m['media.play_error']({}) : track.name}
					</p>
				</div>
				<LikeButton fileId={track.id} />
			</div>
			<div class="space-y-4">
				<SeekBar class="flex" />
				<Transport large />
				<Volume class="mx-auto flex w-48" />
			</div>
		</div>
	</aside>
	<AddToPlaylistDialog bind:open={addingToPlaylist} fileIds={[track.id]} />
{/if}
