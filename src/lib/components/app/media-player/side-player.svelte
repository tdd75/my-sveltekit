<script lang="ts">
	import { player, titleOf } from '#lib/stores/player.svelte.js';
	import { morph } from '#lib/view-transition.js';
	import * as m from '#lib/paraglide/messages.js';
	import { ChevronDown, Music, X } from '@lucide/svelte';
	import SeekBar from './seek-bar.svelte';
	import Transport from './transport.svelte';
	import Volume from './volume.svelte';

	const track = $derived(player.track);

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
			<span class="text-xs font-medium tracking-wider text-muted-foreground uppercase">
				{m['media.now_playing']({})}
			</span>
			<button
				class="flex size-9 items-center justify-center rounded-full text-muted-foreground hover:bg-accent hover:text-foreground"
				aria-label={m['media.close']({})}
				title={m['media.close']({})}
				onclick={() => morph(() => player.stopMusic())}
			>
				<X class="size-4" />
			</button>
		</div>

		<div
			class="relative flex min-h-0 flex-1 flex-col justify-center gap-8 overflow-y-auto px-8 pb-8"
		>
			<div
				class="mx-auto flex aspect-square w-full max-w-80 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-2xl"
				style:view-transition-name="music-art"
			>
				<Music class="size-24" />
			</div>
			<div class="min-w-0 text-center">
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
			<div class="space-y-4">
				<SeekBar class="flex" />
				<Transport large />
				<Volume class="mx-auto flex w-48" />
			</div>
		</div>
	</aside>
{/if}
