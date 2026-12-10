<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { Dialog } from 'bits-ui';
	import { onDestroy, untrack } from 'svelte';
	import PageTitle from '#lib/components/app/page-title.svelte';
	import PickFilesDialog from '#lib/components/app/pick-files-dialog.svelte';
	import PlaylistNameDialog from '#lib/components/app/playlist-name-dialog.svelte';
	import ScrollToTop from '#lib/components/app/scroll-to-top.svelte';
	import SidePlayer from '#lib/components/app/media-player/side-player.svelte';
	import TrackList from '#lib/components/app/track-list.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import { PagedFiles, whenVisible } from '#lib/paged-files.svelte.js';
	import { playlistService, type Playlist } from '#lib/services/playlist.js';
	import type { StoredFile } from '#lib/services/file.js';
	import { likes } from '#lib/stores/likes.svelte.js';
	import { player } from '#lib/stores/player.svelte.js';
	import * as m from '#lib/paraglide/messages.js';
	import {
		ChevronLeft,
		Heart,
		ListMusic,
		LoaderCircle,
		Pencil,
		Play,
		Plus,
		Trash2
	} from '@lucide/svelte';

	const PAGE_SIZE = 50;

	const id = $derived(Number(page.params.id));
	let playlist = $state<Playlist | null>(null);
	let error = $state('');
	let renaming = $state(false);
	let confirmingDelete = $state(false);
	let deleting = $state(false);
	let adding = $state(false);

	const tracks = new PagedFiles(
		(pageNumber) => playlistService.tracks(id, pageNumber, PAGE_SIZE),
		PAGE_SIZE
	);
	const liked = $derived(playlist?.kind === 'liked');
	// Unliking a track here takes it off the list right away.
	const items = $derived(liked ? tracks.items.filter((file) => likes.has(file.id)) : tracks.items);
	const count = $derived(
		liked ? tracks.count - (tracks.items.length - items.length) : tracks.count
	);

	$effect(() => {
		const current = id;
		untrack(() => {
			playlist = null;
			error = '';
			playlistService
				.get(current)
				.then((found) => (playlist = found))
				.catch((err) => (error = err.message));
			tracks.load();
		});
	});

	$effect(() => {
		const changed = player.changedCover;
		if (changed) untrack(() => tracks.replace(changed));
	});

	onDestroy(() => tracks.destroy());

	async function remove(file: StoredFile) {
		if (liked) {
			await likes.toggle(file.id);
			return;
		}
		await playlistService.removeTrack(id, file.id).catch(() => {});
		tracks.drop(file.id);
	}

	async function addTracks(ids: number[]) {
		playlist = await playlistService.addTracks(id, ids);
		await tracks.load();
	}

	async function rename(name: string) {
		playlist = await playlistService.rename(id, name);
	}

	async function removePlaylist() {
		deleting = true;
		try {
			await playlistService.remove(id);
			confirmingDelete = false;
			await goto('/user/music/playlists');
		} catch (err) {
			error = err instanceof Error ? err.message : String(err);
		} finally {
			deleting = false;
		}
	}
</script>

<PageTitle parts={[playlist?.name ?? m['media.playlists']({}), m['media.music']({})]} />

<div class="app-container flex min-h-[calc(100vh-8rem)] items-start gap-8">
	<div class="min-w-0 flex-1 pt-6 pb-24 sm:py-12">
		<a
			href="/user/music/playlists"
			class="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
		>
			<ChevronLeft class="size-4" />
			{m['media.playlists']({})}
		</a>

		{#if error && !playlist}
			<p class="py-10 text-center text-destructive">{error}</p>
		{:else}
			<div class="mb-6 flex flex-wrap items-end gap-4 sm:gap-6">
				<span
					class="flex size-24 shrink-0 items-center justify-center rounded-xl sm:size-32 {liked
						? 'bg-linear-to-br from-rose-500 to-violet-600 text-white'
						: 'bg-muted text-muted-foreground'}"
				>
					{#if liked}
						<Heart class="size-10 fill-current sm:size-12" />
					{:else}
						<ListMusic class="size-10 sm:size-12" />
					{/if}
				</span>
				<div class="min-w-0 flex-1">
					<div class="flex min-w-0 items-center gap-1">
						<h1 class="truncate text-2xl font-bold sm:text-3xl">{playlist?.name ?? ''}</h1>
						{#if playlist?.kind === 'custom'}
							<button
								class="flex size-8 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
								aria-label={m['media.rename']({})}
								title={m['media.rename']({})}
								onclick={() => (renaming = true)}
							>
								<Pencil class="size-4" />
							</button>
						{/if}
					</div>
					{#if !tracks.loading}
						<p class="mt-1 text-sm text-muted-foreground">
							{count === 1 ? m['media.track_one']({}) : m['media.tracks']({ count })}
						</p>
					{/if}
					<div class="mt-3 flex flex-wrap items-center gap-2">
						<Button
							size="sm"
							class="rounded-full px-4"
							disabled={count === 0}
							onclick={() => player.playAll({ playlistId: id })}
						>
							<Play class="size-4 fill-current" />
							{m['media.play_all']({})}
						</Button>
						{#if playlist?.kind === 'custom'}
							<Button
								size="sm"
								variant="outline"
								class="rounded-full px-4"
								onclick={() => (adding = true)}
							>
								<Plus class="size-4" />
								{m['media.add_songs']({})}
							</Button>
							<Button
								size="sm"
								variant="ghost"
								class="rounded-full text-destructive hover:text-destructive"
								onclick={() => (confirmingDelete = true)}
							>
								<Trash2 class="size-4" />
								{m['media.delete_playlist']({})}
							</Button>
						{/if}
					</div>
				</div>
			</div>

			{#if tracks.loading}
				<div class="flex justify-center py-20 text-muted-foreground">
					<LoaderCircle class="size-6 animate-spin" aria-label={m['media.loading']({})} />
				</div>
			{:else if items.length === 0}
				<div class="rounded-xl border border-dashed py-16 text-center text-muted-foreground">
					<p class="px-6">{liked ? m['media.empty_liked']({}) : m['media.empty_playlist']({})}</p>
					{#if liked}
						<Button variant="outline" class="mt-4" href="/user/music">
							{m['media.songs']({})}
						</Button>
					{:else}
						<Button variant="outline" class="mt-4 rounded-full" onclick={() => (adding = true)}>
							<Plus class="size-4" />
							{m['media.add_songs']({})}
						</Button>
					{/if}
				</div>
			{:else}
				<TrackList
					{items}
					onPlay={(file) => player.playTrack(file, { playlistId: id })}
					onRemove={remove}
					onDeleted={(file) => tracks.drop(file.id)}
				/>
				{#if tracks.hasMore}
					<div
						use:whenVisible={tracks.loadMore}
						class="flex justify-center py-6 text-muted-foreground"
					>
						{#if tracks.loadingMore}<LoaderCircle class="size-5 animate-spin" />{/if}
					</div>
				{/if}
			{/if}
		{/if}
	</div>
	<SidePlayer />
</div>

<ScrollToTop />

<PickFilesDialog
	bind:open={adding}
	media="audio"
	title={m['media.add_songs']({})}
	submitLabel={m['media.add']({})}
	onPick={addTracks}
/>

<PlaylistNameDialog
	bind:open={renaming}
	title={m['media.rename']({})}
	initial={playlist?.name ?? ''}
	submitLabel={m['media.save']({})}
	onSubmit={rename}
/>

<Dialog.Root
	open={confirmingDelete}
	onOpenChange={(open) => {
		if (!deleting) confirmingDelete = open;
	}}
>
	<Dialog.Portal>
		<Dialog.Overlay class="fixed inset-0 z-50 bg-black/50" />
		<Dialog.Content
			class="fixed top-1/2 left-1/2 z-50 w-[calc(100vw-2rem)] max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-lg border bg-background p-6 shadow-xl outline-none"
		>
			<Dialog.Title class="text-lg font-semibold break-words">
				{m['media.delete_playlist']({})}
			</Dialog.Title>
			<Dialog.Description class="mt-2 text-sm text-muted-foreground">
				{m['media.delete_playlist_confirm']({ name: playlist?.name ?? '' })}
			</Dialog.Description>
			<div class="mt-6 flex justify-end gap-2">
				<Button variant="ghost" disabled={deleting} onclick={() => (confirmingDelete = false)}>
					{m['media.cancel']({})}
				</Button>
				<Button variant="destructive" disabled={deleting} onclick={removePlaylist}>
					{#if deleting}<LoaderCircle class="size-4 animate-spin" />{/if}
					{m['media.delete_playlist']({})}
				</Button>
			</div>
		</Dialog.Content>
	</Dialog.Portal>
</Dialog.Root>
