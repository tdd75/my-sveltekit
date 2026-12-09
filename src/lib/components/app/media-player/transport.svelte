<script lang="ts">
	import { player } from '#lib/stores/player.svelte.js';
	import * as m from '#lib/paraglide/messages.js';
	import {
		Pause,
		Play,
		Repeat as RepeatIcon,
		Repeat1,
		Shuffle,
		SkipBack,
		SkipForward
	} from '@lucide/svelte';

	// On phones the bar keeps only play (swipes handle skipping); the full player shows everything, larger.
	let { large = false }: { large?: boolean } = $props();

	const repeatLabel = $derived(
		player.repeat === 'one'
			? m['media.repeat_one']({})
			: player.repeat === 'all'
				? m['media.repeat_all']({})
				: m['media.repeat_off']({})
	);
	const toggleSize = $derived(large ? 'flex size-11' : 'hidden size-8 sm:flex');
	const skipSize = $derived(large ? 'size-12' : 'size-9');
	const icon = $derived(large ? 'size-6' : 'size-4');
</script>

<div class="flex items-center {large ? 'justify-between' : 'gap-1 sm:gap-2'}">
	<button
		class="{toggleSize} items-center justify-center rounded-full transition-colors hover:bg-accent {player.shuffle
			? 'text-primary'
			: 'text-muted-foreground'}"
		aria-label={m['media.shuffle']({})}
		aria-pressed={player.shuffle}
		title={m['media.shuffle']({})}
		onclick={() => (player.shuffle = !player.shuffle)}
	>
		<Shuffle class={large ? 'size-5' : 'size-4'} />
	</button>
	<button
		class="{large
			? 'flex'
			: 'hidden sm:flex'} {skipSize} items-center justify-center rounded-full hover:bg-accent"
		aria-label={m['media.previous']({})}
		title={m['media.previous']({})}
		onclick={player.previous}
	>
		<SkipBack class="{icon} fill-current" />
	</button>
	<button
		class="flex {large
			? 'size-16'
			: 'size-10'} items-center justify-center rounded-full bg-foreground text-background transition-transform hover:scale-105"
		aria-label={player.playing ? m['media.pause']({}) : m['media.play']({})}
		onclick={player.toggle}
	>
		{#if player.playing}
			<Pause class="{icon} fill-current" />
		{:else}
			<Play class="ml-0.5 {icon} fill-current" />
		{/if}
	</button>
	<button
		class="{large
			? 'flex'
			: 'hidden sm:flex'} {skipSize} items-center justify-center rounded-full hover:bg-accent"
		aria-label={m['media.next']({})}
		title={m['media.next']({})}
		onclick={() => player.next()}
	>
		<SkipForward class="{icon} fill-current" />
	</button>
	<button
		class="{toggleSize} items-center justify-center rounded-full transition-colors hover:bg-accent {player.repeat !==
		'off'
			? 'text-primary'
			: 'text-muted-foreground'}"
		aria-label={repeatLabel}
		title={repeatLabel}
		onclick={() => player.cycleRepeat()}
	>
		{#if player.repeat === 'one'}
			<Repeat1 class={large ? 'size-5' : 'size-4'} />
		{:else}
			<RepeatIcon class={large ? 'size-5' : 'size-4'} />
		{/if}
	</button>
</div>
