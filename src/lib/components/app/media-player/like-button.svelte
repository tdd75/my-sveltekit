<script lang="ts">
	import { Heart } from '@lucide/svelte';
	import { likes } from '#lib/stores/likes.svelte.js';
	import * as m from '#lib/paraglide/messages.js';

	let {
		fileId,
		class: className = 'size-9',
		iconClass = 'size-5'
	}: { fileId: number; class?: string; iconClass?: string } = $props();

	const liked = $derived(likes.has(fileId));
</script>

<button
	class="flex shrink-0 items-center justify-center rounded-full transition-colors hover:bg-accent {liked
		? 'text-rose-500'
		: 'text-muted-foreground hover:text-foreground'} {className}"
	aria-label={liked ? m['media.unlike']({}) : m['media.like']({})}
	title={liked ? m['media.unlike']({}) : m['media.like']({})}
	aria-pressed={liked}
	onclick={(event) => {
		event.stopPropagation();
		likes.toggle(fileId);
	}}
>
	<Heart class="{iconClass} {liked ? 'fill-current' : ''}" />
</button>
