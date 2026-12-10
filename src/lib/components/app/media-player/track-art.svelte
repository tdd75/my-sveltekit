<script lang="ts">
	import { Music } from '@lucide/svelte';
	import type { StoredFile } from '#lib/services/file.js';

	interface Props {
		file: StoredFile;
		class?: string;
		iconClass?: string;
		/** View transition name, so the cover morphs between the bar and the player. */
		name?: string;
	}

	let { file, class: className = '', iconClass = 'size-5', name }: Props = $props();

	// Cover links expire; fall back to the music icon instead of a broken image.
	let broken = $state('');
	const cover = $derived(
		file.thumbnail_url && file.thumbnail_url !== broken ? file.thumbnail_url : ''
	);
</script>

<span
	class="flex shrink-0 items-center justify-center overflow-hidden bg-primary text-primary-foreground {className}"
	style:view-transition-name={name}
>
	{#if cover}
		<img src={cover} alt="" class="size-full object-cover" onerror={() => (broken = cover)} />
	{:else}
		<Music class={iconClass} />
	{/if}
</span>
