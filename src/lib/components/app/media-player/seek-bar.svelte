<script lang="ts">
	import { player } from '#lib/stores/player.svelte.js';
	import { formatTime } from '#lib/playlist.js';
	import * as m from '#lib/paraglide/messages.js';

	let { class: classes = '' }: { class?: string } = $props();

	const progress = $derived(player.duration ? (player.time / player.duration) * 100 : 0);
</script>

<div class="w-full items-center gap-2 text-xs text-muted-foreground tabular-nums {classes}">
	<span class="w-10 text-right">{formatTime(player.time)}</span>
	<input
		type="range"
		class="media-range flex-1"
		min="0"
		max={player.duration || 0}
		step="any"
		value={player.time}
		style="--progress: {progress}%"
		aria-label={m['media.seek']({})}
		oninput={(event) =>
			player.audio && (player.audio.currentTime = Number(event.currentTarget.value))}
		onchange={() => player.scheduleSave()}
	/>
	<span class="w-10">{formatTime(player.duration)}</span>
</div>
