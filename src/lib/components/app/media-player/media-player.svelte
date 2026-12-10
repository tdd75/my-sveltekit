<script lang="ts">
	import { onDestroy, onMount } from 'svelte';
	import { afterNavigate } from '$app/navigation';
	import { page } from '$app/state';
	import { player } from '#lib/stores/player.svelte.js';
	import { likes } from '#lib/stores/likes.svelte.js';
	import MusicBar from './music-bar.svelte';
	import VideoPlayer from './video-player.svelte';

	let barHeight = $state(0);

	$effect(() => {
		player.onMusicPage = page.url.pathname.startsWith('/user/music');
	});

	// Other fixed bottom elements sit above the music bar through this variable.
	$effect(() => {
		const height = player.barVisible && !player.docked ? barHeight : 0;
		document.documentElement.style.setProperty('--player-h', `${height}px`);
	});

	afterNavigate(({ from }) => {
		if (from && player.video) player.videoMode = 'mini';
	});

	onMount(() => {
		player.restore();
		likes.load();
	});

	// Saves on any change to the track or play settings; position is saved below.
	$effect(() => {
		void [player.current, player.queue.length, player.shuffle, player.repeat];
		player.scheduleSave();
	});

	$effect(() => {
		if (!player.playing) return;
		const timer = setInterval(() => player.save(), 15_000);
		return () => clearInterval(timer);
	});

	function onVisibilityChange() {
		if (document.visibilityState === 'hidden') player.save(true);
		else player.refresh();
	}

	onDestroy(() => {
		player.detach();
		likes.clear();
		player.closeVideo();
	});
</script>

<svelte:document onvisibilitychange={onVisibilityChange} />
<svelte:window onpagehide={() => player.save(true)} onfocus={() => player.refresh()} />

<MusicBar bind:height={barHeight} />
<VideoPlayer />
<div style="height: var(--player-h)" aria-hidden="true"></div>
