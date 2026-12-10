<!-- One photo album or video collection: its files in the order they were added. -->
<script lang="ts">
	import { goto } from '$app/navigation';
	import { Dialog, DropdownMenu } from 'bits-ui';
	import { onDestroy, untrack } from 'svelte';
	import FileMenu from './file-menu.svelte';
	import PageTitle from './page-title.svelte';
	import PhotoViewer from './photo-viewer.svelte';
	import PickFilesDialog from './pick-files-dialog.svelte';
	import PlaylistNameDialog from './playlist-name-dialog.svelte';
	import ScrollToTop from './scroll-to-top.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import { GROUPS, type GroupKind } from '#lib/media-groups.js';
	import { PagedFiles, whenVisible } from '#lib/paged-files.svelte.js';
	import { playlistService, type Playlist } from '#lib/services/playlist.js';
	import type { StoredFile } from '#lib/services/file.js';
	import { player, titleOf } from '#lib/stores/player.svelte.js';
	import { formatBytes } from '#lib/utils.js';
	import * as m from '#lib/paraglide/messages.js';
	import {
		ChevronLeft,
		Clapperboard,
		Images,
		LoaderCircle,
		Pencil,
		Play,
		Plus,
		Trash2,
		X
	} from '@lucide/svelte';

	let { kind, id }: { kind: GroupKind; id: number } = $props();

	const PAGE_SIZE = 60;

	const group = $derived(GROUPS[kind]);
	const Icon = $derived(kind === 'album' ? Images : Clapperboard);

	let current = $state<Playlist | null>(null);
	let error = $state('');
	let adding = $state(false);
	let renaming = $state(false);
	let confirmingDelete = $state(false);
	let deleting = $state(false);
	let viewing = $state<number | null>(null);

	const files = new PagedFiles(
		(pageNumber) => playlistService.tracks(id, pageNumber, PAGE_SIZE),
		PAGE_SIZE
	);

	$effect(() => {
		const target = id;
		untrack(() => {
			current = null;
			error = '';
			playlistService
				.get(target)
				.then((found) => (current = found))
				.catch((err) => (error = err.message));
			files.load();
		});
	});

	onDestroy(() => files.destroy());

	async function add(ids: number[]) {
		current = await playlistService.addTracks(id, ids);
		await files.load();
	}

	async function remove(file: StoredFile) {
		await playlistService.removeTrack(id, file.id).catch(() => {});
		files.drop(file.id);
	}

	async function rename(name: string) {
		current = await playlistService.rename(id, name);
	}

	async function removeGroup() {
		deleting = true;
		try {
			await playlistService.remove(id);
			confirmingDelete = false;
			await goto(group.listHref);
		} catch (err) {
			error = err instanceof Error ? err.message : String(err);
		} finally {
			deleting = false;
		}
	}

	// Plays the collection in order, so a series moves on to the next episode by itself.
	function play(file: StoredFile) {
		player.openVideo(files.items, file);
	}

	const overlayButton =
		'absolute flex items-center justify-center rounded-full bg-black/60 text-white transition-opacity hover:bg-black/80 focus-visible:opacity-100 data-[state=open]:opacity-100 sm:opacity-0 sm:group-hover:opacity-100';
</script>

{#snippet removeItem(file: StoredFile)}
	{#snippet items(item: string)}
		<DropdownMenu.Item class={item} onSelect={() => remove(file)}>
			<X class="size-4" />
			{group.removeFrom()}
		</DropdownMenu.Item>
	{/snippet}
	<FileMenu
		{file}
		class="{overlayButton} {kind === 'album' ? 'top-1.5 right-1.5 size-7' : 'top-2 right-2 size-8'}"
		iconClass={kind === 'album' ? 'size-3.5' : 'size-4'}
		{items}
		onChanged={(changed) => files.replace(changed)}
		onDeleted={(deleted) => files.drop(deleted.id)}
	/>
{/snippet}

<PageTitle parts={[current?.name ?? group.groups(), group.section()]} />

<div class="app-container min-h-[calc(100vh-8rem)] pt-6 pb-24 sm:py-12">
	<a
		href={group.listHref}
		class="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
	>
		<ChevronLeft class="size-4" />
		{group.groups()}
	</a>

	{#if error && !current}
		<p class="py-10 text-center text-destructive">{error}</p>
	{:else}
		<div class="mb-6 flex flex-wrap items-end gap-4 sm:gap-6">
			<span
				class="flex size-24 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-muted text-muted-foreground sm:size-32"
			>
				{#if files.items[0]?.thumbnail_url}
					<img src={files.items[0].thumbnail_url} alt="" class="size-full object-cover" />
				{:else}
					<Icon class="size-10 sm:size-12" />
				{/if}
			</span>
			<div class="min-w-0 flex-1">
				<div class="flex min-w-0 items-center gap-1">
					<h1 class="truncate text-2xl font-bold sm:text-3xl">{current?.name ?? ''}</h1>
					{#if current}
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
				{#if current}
					<p class="mt-1 text-sm text-muted-foreground">{group.count(files.count)}</p>
				{/if}
				<div class="mt-3 flex flex-wrap items-center gap-2">
					{#if kind === 'collection' && files.items.length > 0}
						<Button size="sm" class="rounded-full px-4" onclick={() => play(files.items[0])}>
							<Play class="size-4 fill-current" />
							{m['media.play_all']({})}
						</Button>
					{/if}
					<Button
						size="sm"
						variant={kind === 'collection' && files.items.length > 0 ? 'outline' : 'default'}
						class="rounded-full px-4"
						onclick={() => (adding = true)}
					>
						<Plus class="size-4" />
						{group.add()}
					</Button>
					<Button
						size="sm"
						variant="ghost"
						class="rounded-full text-destructive hover:text-destructive"
						onclick={() => (confirmingDelete = true)}
					>
						<Trash2 class="size-4" />
						{group.deleteGroup()}
					</Button>
				</div>
			</div>
		</div>

		{#if files.loading}
			<div class="flex justify-center py-20 text-muted-foreground">
				<LoaderCircle class="size-6 animate-spin" aria-label={m['media.loading']({})} />
			</div>
		{:else if files.items.length === 0}
			<div class="rounded-xl border border-dashed py-16 text-center text-muted-foreground">
				<p class="px-6">{group.empty()}</p>
				<Button variant="outline" class="mt-4 rounded-full" onclick={() => (adding = true)}>
					<Plus class="size-4" />
					{group.add()}
				</Button>
			</div>
		{:else if kind === 'album'}
			<div class="grid grid-cols-3 gap-1 sm:grid-cols-4 sm:gap-2 lg:grid-cols-6">
				{#each files.items as file, index (file.id)}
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
						{@render removeItem(file)}
					</div>
				{/each}
			</div>
		{:else}
			<ol class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
				{#each files.items as file, index (file.id)}
					<li class="group relative">
						<button class="flex w-full flex-col gap-2 text-left" onclick={() => play(file)}>
							<span
								class="relative flex aspect-video w-full items-center justify-center overflow-hidden rounded-xl bg-muted text-muted-foreground"
							>
								{#if file.thumbnail_url}
									<img
										src={file.thumbnail_url}
										alt=""
										loading="lazy"
										class="size-full object-cover transition-transform duration-300 group-hover:scale-105"
									/>
								{:else}
									<Clapperboard class="size-8" />
								{/if}
								<span
									class="absolute top-2 left-2 rounded-md bg-black/70 px-1.5 py-0.5 text-xs font-semibold text-white tabular-nums"
								>
									{index + 1}
								</span>
							</span>
							<span class="min-w-0 px-0.5">
								<span class="block truncate text-sm font-medium">{titleOf(file)}</span>
								<span class="block text-xs text-muted-foreground">{formatBytes(file.size)}</span>
							</span>
						</button>
						{@render removeItem(file)}
					</li>
				{/each}
			</ol>
		{/if}
		{#if files.hasMore}
			<div use:whenVisible={files.loadMore} class="flex justify-center py-6 text-muted-foreground">
				{#if files.loadingMore}<LoaderCircle class="size-5 animate-spin" />{/if}
			</div>
		{/if}
	{/if}
</div>

<ScrollToTop />

{#if kind === 'album'}
	<PhotoViewer photos={files} bind:index={viewing} onDeleted={(file) => files.drop(file.id)} />
{/if}

<PickFilesDialog
	bind:open={adding}
	media={group.media}
	title={group.add()}
	submitLabel={m['media.add']({})}
	onPick={add}
/>

<PlaylistNameDialog
	bind:open={renaming}
	title={m['media.rename']({})}
	initial={current?.name ?? ''}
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
			<Dialog.Title class="text-lg font-semibold break-words">{group.deleteGroup()}</Dialog.Title>
			<Dialog.Description class="mt-2 text-sm text-muted-foreground">
				{group.deleteConfirm(current?.name ?? '')}
			</Dialog.Description>
			<div class="mt-6 flex justify-end gap-2">
				<Button variant="ghost" disabled={deleting} onclick={() => (confirmingDelete = false)}>
					{m['media.cancel']({})}
				</Button>
				<Button variant="destructive" disabled={deleting} onclick={removeGroup}>
					{#if deleting}<LoaderCircle class="size-4 animate-spin" />{/if}
					{group.deleteGroup()}
				</Button>
			</div>
		</Dialog.Content>
	</Dialog.Portal>
</Dialog.Root>
