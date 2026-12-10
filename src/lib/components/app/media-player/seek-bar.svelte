<script lang="ts">
	import { player } from '#lib/stores/player.svelte.js';
	import { formatTime } from '#lib/playlist.js';
	import * as m from '#lib/paraglide/messages.js';

	let { class: classes = '', stacked = false }: { class?: string; stacked?: boolean } = $props();

	const progress = $derived(player.duration ? (player.time / player.duration) * 100 : 0);
</script>

{#snippet range()}
	<input
		type="range"
		class="media-range {stacked ? 'w-full' : 'flex-1'}"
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
{/snippet}

{#if stacked}
	<!-- Full-width bar with the times underneath, for the full-screen player. -->
	<div class="w-full text-xs text-muted-foreground tabular-nums {classes}">
		{@render range()}
		<div class="mt-1 flex justify-between">
			<span>{formatTime(player.time)}</span>
			<span>{formatTime(player.duration)}</span>
		</div>
	</div>
{:else}
	<div class="flex w-full items-center gap-2 text-xs text-muted-foreground tabular-nums {classes}">
		<span class="w-10 text-right">{formatTime(player.time)}</span>
		{@render range()}
		<span class="w-10">{formatTime(player.duration)}</span>
	</div>
{/if}
