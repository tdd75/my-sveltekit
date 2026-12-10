<script lang="ts">
	import { resolve } from '$app/paths';
	import PageTitle from '#lib/components/app/page-title.svelte';
	import PhotoViewer from '#lib/components/app/photo-viewer.svelte';
	import ScrollToTop from '#lib/components/app/scroll-to-top.svelte';
	import FileMenu from '#lib/components/app/file-menu.svelte';
	import DocumentTabs from '#lib/components/app/document-tabs.svelte';
	import GroupTabs from '#lib/components/app/group-tabs.svelte';
	import AddToPlaylistDialog from '#lib/components/app/add-to-playlist-dialog.svelte';
	import MusicTabs from '#lib/components/app/music-tabs.svelte';
	import TrackList from '#lib/components/app/track-list.svelte';
	import ViewToggle, { type View } from '#lib/components/app/view-toggle.svelte';
	import FindCoversDialog from '#lib/components/app/find-covers-dialog.svelte';
	import { coverFinder } from '#lib/stores/cover-finder.svelte.js';
	import { onDestroy, onMount, untrack } from 'svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import { PagedFiles, whenVisible } from '#lib/paged-files.svelte.js';
	import { fileService, type MediaKind, type StoredFile } from '#lib/services/file.js';
	import { player, titleOf } from '#lib/stores/player.svelte.js';
	import { formatBytes } from '#lib/utils.js';
	import * as m from '#lib/paraglide/messages.js';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import {
		BookOpen,
		Clapperboard,
		FileText,
		Image,
		ImageDown,
		LoaderCircle,
		Music,
		Play,
		Plus,
		Search,
		X
	} from '@lucide/svelte';
	import { DropdownMenu } from 'bits-ui';
	import { GROUPS } from '#lib/media-groups.js';

	const PAGE_SIZE = 50;

	let { tab }: { tab: MediaKind } = $props();
	const track = $derived(player.track);

	const list = new PagedFiles(
		(page, query) =>
			fileService.list(
				page,
				PAGE_SIZE,
				tab === 'image' ? '-created_at' : 'name',
				query,
				null,
				'',
				tab
			),
		PAGE_SIZE
	);
	let viewing = $state<number | null>(null);
	let findingCovers = $state(false);
	// Documents show as covers or as rows, remembered on this device.
	let view = $state<View>('grid');

	function setView(next: View) {
		view = next;
		try {
			localStorage.setItem('documents.view', next);
		} catch {
			// storage unavailable
		}
	}

	function dropDeleted(file: StoredFile) {
		list.drop(file.id);
		if (viewing !== null && viewing >= list.items.length) {
			viewing = list.items.length ? list.items.length - 1 : null;
		}
	}

	// Phones have no hover, so the delete button always shows there.
	const overlayButton =
		'absolute flex items-center justify-center rounded-full bg-black/60 text-white transition-opacity hover:bg-black/80 focus-visible:opacity-100 data-[state=open]:opacity-100 sm:opacity-0 sm:group-hover:opacity-100';

	const text = $derived(
		{
			audio: {
				title: m['media.music']({}),
				description: m['media.music_description']({}),
				search: m['media.search_music']({}),
				empty: m['media.empty_music']({}),
				icon: Music,
				count: (n: number) => (n === 1 ? m['media.track_one']({}) : m['media.tracks']({ count: n }))
			},
			video: {
				title: m['media.videos']({}),
				description: m['media.videos_description']({}),
				search: m['media.search_videos']({}),
				empty: m['media.empty_videos']({}),
				icon: Clapperboard,
				count: (n: number) =>
					n === 1 ? m['media.video_one']({}) : m['media.video_count']({ count: n })
			},
			image: {
				title: m['media.photos']({}),
				description: m['media.photos_description']({}),
				search: m['media.search_photos']({}),
				empty: m['media.empty_photos']({}),
				icon: Image,
				count: (n: number) =>
					n === 1 ? m['media.photo_one']({}) : m['media.photo_count']({ count: n })
			},
			document: {
				title: m['media.documents']({}),
				description: m['media.documents_description']({}),
				search: m['media.search_documents']({}),
				empty: m['media.empty_documents']({}),
				icon: FileText,
				count: (n: number) =>
					n === 1 ? m['media.document_one']({}) : m['media.document_count']({ count: n })
			}
		}[tab]
	);

	$effect(() => {
		void tab;
		untrack(() => {
			viewing = null;
			list.reset();
		});
	});

	onMount(() => {
		if (tab === 'audio') coverFinder.resume();
		try {
			if (localStorage.getItem('documents.view') === 'list') view = 'list';
		} catch {
			// storage unavailable
		}
	});

	// Each cover shows as soon as it's found; a reload at the end catches anything missed.
	let coverStatus = coverFinder.progress?.status;
	$effect(() => {
		const found = coverFinder.progress?.result?.file;
		if (found) untrack(() => player.fileChanged(found));
	});
	$effect(() => {
		const status = coverFinder.progress?.status;
		if (tab === 'audio' && coverStatus === 'running' && status === 'completed') {
			untrack(() => list.load());
		}
		coverStatus = status;
	});

	$effect(() => {
		const deleted = player.deletedFile;
		if (deleted !== null) untrack(() => list.drop(deleted));
	});

	$effect(() => {
		const changed = player.changedFile;
		if (changed) untrack(() => list.replace(changed));
	});

	function onKeydown(event: KeyboardEvent) {
		const target = event.target as HTMLElement;
		if (event.code !== 'Space' || tab !== 'audio' || !track || player.video) return;
		if (target.closest('input, textarea, button, a, [contenteditable], [role="dialog"]')) return;
		event.preventDefault();
		player.toggle();
	}

	onDestroy(() => list.destroy());

	// Photos go into albums, videos into collections.
	const groupKind = $derived(tab === 'image' ? 'album' : 'collection');
	let groupFileIds = $state<number[]>([]);
	let addingToGroup = $state(false);

	function formatDate(value: string) {
		return new Date(value).toLocaleDateString(getLocale());
	}

	function isBook(file: StoredFile) {
		return file.content_type === 'application/epub+zip' || /\.epub$/i.test(file.name);
	}
</script>

<PageTitle parts={[text.title]} />

<svelte:window onkeydown={onKeydown} />

<div class="app-container flex min-h-[calc(100vh-8rem)] items-start gap-8">
	<div class="min-w-0 flex-1 pt-6 pb-24 sm:py-12">
		<div class="mb-6 flex flex-wrap items-end justify-between gap-4">
			<div>
				<h1 class="text-2xl font-bold sm:text-3xl">{text.title}</h1>
				<p class="mt-2 hidden text-muted-foreground sm:block">{text.description}</p>
			</div>
		</div>
		{#if tab === 'audio'}<MusicTabs />{/if}
		{#if tab === 'document'}<DocumentTabs />{/if}
		{#if tab === 'image'}<GroupTabs kind="album" />{/if}
		{#if tab === 'video'}<GroupTabs kind="collection" />{/if}

		<div class="mb-4 flex flex-wrap items-center gap-3">
			<label class="relative flex min-w-0 flex-1 items-center sm:max-w-sm">
				<Search class="pointer-events-none absolute left-2.5 size-4 text-muted-foreground" />
				<input
					type="search"
					class="h-9 w-full rounded-md border bg-background pr-8 pl-8 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-search-cancel-button]:hidden"
					placeholder={text.search}
					aria-label={text.search}
					value={list.query}
					oninput={(event) => list.search(event.currentTarget.value)}
				/>
				{#if list.query}
					<button
						class="absolute right-2 text-muted-foreground hover:text-foreground"
						aria-label={m['media.clear_search']({})}
						onclick={() => list.reset()}
					>
						<X class="size-4" />
					</button>
				{/if}
			</label>
			{#if !list.loading && list.count > 0}
				<span class="text-sm text-muted-foreground">{text.count(list.count)}</span>
				{#if tab === 'audio'}
					<Button
						size="sm"
						variant="outline"
						class="ml-auto rounded-full px-4"
						disabled={coverFinder.running}
						onclick={() => (findingCovers = true)}
					>
						<ImageDown class="size-4" />
						<span class="hidden sm:inline">{m['media.find_covers']({})}</span>
					</Button>
					<Button
						size="sm"
						class="rounded-full px-4"
						onclick={() => player.playAll({ query: list.query })}
					>
						<Play class="size-4 fill-current" />
						{m['media.play_all']({})}
					</Button>
				{/if}
			{/if}
			{#if tab === 'document'}
				<div class="ml-auto flex">
					<ViewToggle {view} onSelect={setView} />
				</div>
			{/if}
		</div>

		{#if tab === 'audio' && coverFinder.progress}
			{@const progress = coverFinder.progress}
			<div class="mb-4 space-y-1.5 rounded-md border px-3 py-2">
				{#if progress.status === 'running'}
					<div class="h-1.5 overflow-hidden rounded-full bg-muted">
						<div
							class="h-full rounded-full bg-primary transition-[width] duration-500"
							style:width="{Math.max(progress.percent, 3)}%"
						></div>
					</div>
				{/if}
				<div class="flex items-center gap-2">
					<p
						class="min-w-0 flex-1 text-sm {progress.status === 'failed'
							? 'text-destructive'
							: 'text-muted-foreground'}"
					>
						{progress.message || m['media.find_covers']({})}
					</p>
					{#if progress.status === 'running'}
						<Button
							variant="ghost"
							size="sm"
							disabled={coverFinder.cancelling}
							onclick={() => coverFinder.cancel()}
						>
							{coverFinder.cancelling ? m['task.cancelling']({}) : m['task.cancel']({})}
						</Button>
					{:else}
						<button
							class="flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
							aria-label={m['files.close']({})}
							onclick={() => (coverFinder.progress = null)}
						>
							<X class="size-4" />
						</button>
					{/if}
				</div>
			</div>
		{/if}

		{#if list.loading}
			<div class="flex justify-center py-20 text-muted-foreground">
				<LoaderCircle class="size-6 animate-spin" aria-label={m['media.loading']({})} />
			</div>
		{:else if list.items.length === 0}
			{@const Icon = text.icon}
			<div
				class="flex flex-col items-center gap-4 rounded-xl border border-dashed py-20 text-center"
			>
				<span class="flex size-14 items-center justify-center rounded-full bg-muted">
					<Icon class="size-6 text-muted-foreground" />
				</span>
				<p class="max-w-sm px-6 text-muted-foreground">
					{list.query ? m['media.no_results']({}) : text.empty}
				</p>
				{#if !list.query}
					<Button variant="outline" href="/user/files">{m['media.go_files']({})}</Button>
				{/if}
			</div>
		{:else if tab === 'audio'}
			<TrackList
				items={list.items}
				onPlay={(file) => player.playTrack(file, { query: list.query })}
				onDeleted={dropDeleted}
			/>
		{:else if tab === 'video'}
			<div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
				{#each list.items as file (file.id)}
					<div class="group relative">
						<button
							class="flex w-full flex-col gap-2 text-left"
							onclick={() => player.openVideo(list.items, file)}
						>
							<span
								class="relative flex aspect-video w-full items-center justify-center overflow-hidden rounded-xl bg-muted"
							>
								{#if file.thumbnail_url}
									<img
										src={file.thumbnail_url}
										alt=""
										loading="lazy"
										class="size-full object-cover transition-transform duration-300 group-hover:scale-105"
									/>
								{:else if file.preview_url}
									<video
										src="{file.preview_url}#t=0.1"
										preload="metadata"
										muted
										class="pointer-events-none size-full object-cover transition-transform duration-300 group-hover:scale-105"
									></video>
								{/if}
								<span
									class="absolute inset-0 flex items-center justify-center bg-black/0 transition-colors group-hover:bg-black/30"
								>
									<span
										class="flex size-12 scale-90 items-center justify-center rounded-full bg-white/90 text-black opacity-0 shadow-lg transition-all group-hover:scale-100 group-hover:opacity-100"
									>
										<Play class="ml-0.5 size-5 fill-current" />
									</span>
								</span>
							</span>
							<span class="min-w-0 px-0.5">
								<span class="block truncate text-sm font-medium">{titleOf(file)}</span>
								<span class="block text-xs text-muted-foreground">
									{formatBytes(file.size)} · {formatDate(file.created_at)}
								</span>
							</span>
						</button>
						{#snippet groupItems(item: string)}
							<DropdownMenu.Item
								class={item}
								onSelect={() => {
									groupFileIds = [file.id];
									addingToGroup = true;
								}}
							>
								<Plus class="size-4" />
								{GROUPS[groupKind].addTo()}
							</DropdownMenu.Item>
						{/snippet}
						<FileMenu
							{file}
							class="{overlayButton} top-2 right-2 size-8"
							iconClass="size-4"
							items={groupItems}
							onDeleted={dropDeleted}
						/>
					</div>
				{/each}
			</div>
		{:else if tab === 'image'}
			<div class="grid grid-cols-3 gap-1 sm:grid-cols-4 sm:gap-2 lg:grid-cols-6">
				{#each list.items as file, index (file.id)}
					<div class="group relative">
						<button
							class="block aspect-square w-full overflow-hidden rounded-md bg-muted outline-none focus-visible:ring-2 focus-visible:ring-ring"
							title={file.name}
							aria-label={file.name}
							onclick={() => (viewing = index)}
						>
							<img
								src={file.thumbnail_url ?? file.preview_url}
								alt=""
								loading="lazy"
								class="size-full object-cover transition-transform duration-300 group-hover:scale-105"
							/>
						</button>
						{#snippet groupItems(item: string)}
							<DropdownMenu.Item
								class={item}
								onSelect={() => {
									groupFileIds = [file.id];
									addingToGroup = true;
								}}
							>
								<Plus class="size-4" />
								{GROUPS[groupKind].addTo()}
							</DropdownMenu.Item>
						{/snippet}
						<FileMenu
							{file}
							class="{overlayButton} top-1.5 right-1.5 size-7"
							iconClass="size-3.5"
							items={groupItems}
							onDeleted={dropDeleted}
						/>
					</div>
				{/each}
			</div>
		{:else if view === 'grid'}
			<div class="grid grid-cols-3 gap-x-3 gap-y-5 sm:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
				{#each list.items as file (file.id)}
					{@const Icon = isBook(file) ? BookOpen : FileText}
					<div class="group relative">
						<a
							href={resolve('/user/documents/[id]', { id: String(file.id) })}
							class="flex flex-col gap-2 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring"
							title={file.name}
						>
							<!-- Every tile is the same size; the cover fits whole inside it. -->
							<span
								class="flex aspect-[2/3] w-full items-center justify-center overflow-hidden rounded-md border bg-muted text-muted-foreground shadow-sm"
							>
								{#if file.thumbnail_url}
									<img
										src={file.thumbnail_url}
										alt=""
										loading="lazy"
										class="size-full object-contain transition-transform duration-300 group-hover:scale-105"
									/>
								{:else}
									<Icon class="size-8" />
								{/if}
							</span>
							<span class="min-w-0">
								<span class="line-clamp-2 text-sm font-medium break-words">{file.name}</span>
								<span class="block text-xs text-muted-foreground">{formatBytes(file.size)}</span>
							</span>
						</a>
						<FileMenu
							{file}
							class="{overlayButton} top-1.5 right-1.5 size-7"
							iconClass="size-3.5"
							onDeleted={dropDeleted}
						/>
					</div>
				{/each}
			</div>
		{:else}
			<ul class="divide-y rounded-xl border">
				{#each list.items as file (file.id)}
					{@const Icon = isBook(file) ? BookOpen : FileText}
					<li
						class="group flex items-center gap-1 pr-2 transition-colors first:rounded-t-xl last:rounded-b-xl hover:bg-accent/60"
					>
						<a
							href={resolve('/user/documents/[id]', { id: String(file.id) })}
							class="flex min-w-0 flex-1 items-center gap-3 py-2.5 pl-3 sm:gap-4 sm:pl-4"
						>
							<span
								class="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-md bg-muted text-muted-foreground"
							>
								{#if file.thumbnail_url}
									<img
										src={file.thumbnail_url}
										alt=""
										loading="lazy"
										class="size-full object-cover"
									/>
								{:else}
									<Icon class="size-4" />
								{/if}
							</span>
							<span class="min-w-0 flex-1">
								<span class="block truncate text-sm font-medium">{file.name}</span>
								<span class="block text-xs text-muted-foreground">
									{formatBytes(file.size)} · {formatDate(file.created_at)}
								</span>
							</span>
						</a>
						<FileMenu {file} onDeleted={dropDeleted} />
					</li>
				{/each}
			</ul>
		{/if}

		{#if !list.loading && list.hasMore}
			<div use:whenVisible={list.loadMore} class="flex justify-center py-6 text-muted-foreground">
				{#if list.loadingMore}<LoaderCircle class="size-5 animate-spin" />{/if}
			</div>
		{/if}
	</div>
</div>

{#if tab === 'image'}
	<PhotoViewer photos={list} bind:index={viewing} onDeleted={dropDeleted} />
{/if}
{#if tab === 'image' || tab === 'video'}
	<AddToPlaylistDialog bind:open={addingToGroup} fileIds={groupFileIds} kind={groupKind} />
{/if}
{#if tab === 'audio'}<FindCoversDialog bind:open={findingCovers} />{/if}

<ScrollToTop />
