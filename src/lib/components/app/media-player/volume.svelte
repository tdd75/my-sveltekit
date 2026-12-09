<script lang="ts">
	import { player } from '#lib/stores/player.svelte.js';
	import * as m from '#lib/paraglide/messages.js';
	import { Volume2, VolumeX } from '@lucide/svelte';

	let { class: classes = '' }: { class?: string } = $props();
</script>

<div class="items-center gap-2 {classes}">
	<button
		class="flex size-8 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-accent hover:text-foreground"
		aria-label={player.muted ? m['media.unmute']({}) : m['media.mute']({})}
		onclick={() => (player.muted = !player.muted)}
	>
		{#if player.muted || player.volume === 0}
			<VolumeX class="size-4" />
		{:else}
			<Volume2 class="size-4" />
		{/if}
	</button>
	<input
		type="range"
		class="media-range w-full"
		min="0"
		max="1"
		step="0.01"
		value={player.muted ? 0 : player.volume}
		style="--progress: {player.muted ? 0 : player.volume * 100}%"
		aria-label={m['media.volume']({})}
		oninput={(event) => {
			player.volume = Number(event.currentTarget.value);
			player.muted = false;
		}}
	/>
</div>
