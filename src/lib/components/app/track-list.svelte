<script lang="ts">
	import { DropdownMenu } from 'bits-ui';
	import AddToPlaylistDialog from '#lib/components/app/add-to-playlist-dialog.svelte';
	import FileMenu from '#lib/components/app/file-menu.svelte';
	import LikeButton from '#lib/components/app/media-player/like-button.svelte';
	import TrackArt from '#lib/components/app/media-player/track-art.svelte';
	import type { StoredFile } from '#lib/services/file.js';
	import { player, titleOf } from '#lib/stores/player.svelte.js';
	import * as m from '#lib/paraglide/messages.js';
	import { ListMinus, ListPlus, Music, Pause, Play } from '@lucide/svelte';

	interface Props {
		items: StoredFile[];
		onPlay: (file: StoredFile) => void;
		/** Shown inside a playlist to take a track out of it. */
		onRemove?: (file: StoredFile) => void;
		/** Called after the file itself was deleted. */
		onDeleted: (file: StoredFile) => void;
	}

	let { items, onPlay, onRemove, onDeleted }: Props = $props();
	const track = $derived(player.track);

	let adding = $state<number[]>([]);
	let addOpen = $state(false);

	function addToPlaylist(file: StoredFile) {
		adding = [file.id];
		addOpen = true;
	}
</script>

<ol class="divide-y rounded-xl border">
	{#each items as file (file.id)}
		{@const active = track?.id === file.id}
		<li
			class="group flex items-center gap-1 pr-2 transition-colors first:rounded-t-xl last:rounded-b-xl hover:bg-accent/60 {active
				? 'bg-accent/60'
				: ''}"
		>
			<button
				class="flex min-w-0 flex-1 items-center gap-3 py-2.5 pl-3 text-left sm:gap-4 sm:pl-4"
				aria-current={active ? 'true' : undefined}
				onclick={() => (active ? player.toggle() : onPlay(file))}
			>
				<span class="relative size-10 shrink-0">
					{#if file.thumbnail_url}
						<TrackArt {file} class="size-10 rounded-md" />
					{:else}
						<span
							class="flex size-10 items-center justify-center rounded-md bg-muted {active
								? 'text-primary'
								: 'text-muted-foreground'}"
						>
							<Music class="size-4" />
						</span>
					{/if}
					<span
						class="absolute inset-0 items-center justify-center rounded-md {file.thumbnail_url
							? 'bg-black/40 text-white'
							: 'bg-muted text-primary'} {active ? 'flex' : 'hidden group-hover:flex'}"
					>
						{#if active && player.playing}
							<Play class="size-4 fill-current group-hover:hidden" />
							<Pause class="hidden size-4 fill-current group-hover:block" />
						{:else}
							<Play class="size-4 fill-current" />
						{/if}
					</span>
				</span>
				<span class="min-w-0 flex-1">
					<span class="block truncate text-sm font-medium" class:text-primary={active}>
						{titleOf(file)}
					</span>
					<span class="block truncate text-xs text-muted-foreground">{file.name}</span>
				</span>
			</button>
			<LikeButton fileId={file.id} iconClass="size-4" />
			<FileMenu {file} {onDeleted}>
				{#snippet items(item)}
					<DropdownMenu.Item class={item} onSelect={() => addToPlaylist(file)}>
						<ListPlus class="size-4" />
						{m['media.add_to_playlist']({})}
					</DropdownMenu.Item>
					{#if onRemove}
						<DropdownMenu.Item class={item} onSelect={() => onRemove(file)}>
							<ListMinus class="size-4" />
							{m['media.remove_from_playlist']({})}
						</DropdownMenu.Item>
					{/if}
				{/snippet}
			</FileMenu>
		</li>
	{/each}
</ol>

<AddToPlaylistDialog bind:open={addOpen} fileIds={adding} />
