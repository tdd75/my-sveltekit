<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { Dialog, DropdownMenu } from 'bits-ui';
	import { onDestroy, untrack } from 'svelte';
	import FileMenu from '#lib/components/app/file-menu.svelte';
	import PageTitle from '#lib/components/app/page-title.svelte';
	import PickFilesDialog from '#lib/components/app/pick-files-dialog.svelte';
	import PlaylistNameDialog from '#lib/components/app/playlist-name-dialog.svelte';
	import ScrollToTop from '#lib/components/app/scroll-to-top.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import { PagedFiles, whenVisible } from '#lib/paged-files.svelte.js';
	import { playlistService, type Playlist } from '#lib/services/playlist.js';
	import type { StoredFile } from '#lib/services/file.js';
	import { formatBytes } from '#lib/utils.js';
	import * as m from '#lib/paraglide/messages.js';
	import {
		BookOpen,
		ChevronLeft,
		FileText,
		Library,
		LoaderCircle,
		Pencil,
		Plus,
		Trash2,
		X
	} from '@lucide/svelte';

	const PAGE_SIZE = 50;

	const id = $derived(Number(page.params.id));
	let shelf = $state<Playlist | null>(null);
	let error = $state('');
	let adding = $state(false);
	let renaming = $state(false);
	let confirmingDelete = $state(false);
	let deleting = $state(false);

	const documents = new PagedFiles(
		(pageNumber) => playlistService.tracks(id, pageNumber, PAGE_SIZE),
		PAGE_SIZE
	);

	$effect(() => {
		const current = id;
		untrack(() => {
			shelf = null;
			error = '';
			playlistService
				.get(current)
				.then((found) => (shelf = found))
				.catch((err) => (error = err.message));
			documents.load();
		});
	});

	onDestroy(() => documents.destroy());

	function isBook(file: StoredFile) {
		return file.content_type === 'application/epub+zip' || /\.epub$/i.test(file.name);
	}

	async function add(ids: number[]) {
		shelf = await playlistService.addTracks(id, ids);
		await documents.load();
	}

	async function remove(file: StoredFile) {
		await playlistService.removeTrack(id, file.id).catch(() => {});
		documents.drop(file.id);
	}

	async function rename(name: string) {
		shelf = await playlistService.rename(id, name);
	}

	async function removeShelf() {
		deleting = true;
		try {
			await playlistService.remove(id);
			confirmingDelete = false;
			await goto('/user/documents/shelves');
		} catch (err) {
			error = err instanceof Error ? err.message : String(err);
		} finally {
			deleting = false;
		}
	}
</script>

<PageTitle parts={[shelf?.name ?? m['media.shelves']({}), m['media.documents']({})]} />

<div class="app-container min-h-[calc(100vh-8rem)] pt-6 pb-24 sm:py-12">
	<a
		href="/user/documents/shelves"
		class="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
	>
		<ChevronLeft class="size-4" />
		{m['media.shelves']({})}
	</a>

	{#if error && !shelf}
		<p class="py-10 text-center text-destructive">{error}</p>
	{:else}
		<div class="mb-6 flex flex-wrap items-end gap-4 sm:gap-6">
			<span
				class="flex h-28 w-21 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground sm:h-36 sm:w-27"
			>
				<Library class="size-10 sm:size-12" />
			</span>
			<div class="min-w-0 flex-1">
				<div class="flex min-w-0 items-center gap-1">
					<h1 class="truncate text-2xl font-bold sm:text-3xl">{shelf?.name ?? ''}</h1>
					{#if shelf}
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
				{#if shelf}
					<p class="mt-1 text-sm text-muted-foreground">
						{documents.count === 1
							? m['media.document_one']({})
							: m['media.document_count']({ count: documents.count })}
					</p>
				{/if}
				<div class="mt-3 flex flex-wrap items-center gap-2">
					<Button size="sm" class="rounded-full px-4" onclick={() => (adding = true)}>
						<Plus class="size-4" />
						{m['media.add_documents']({})}
					</Button>
					<Button
						size="sm"
						variant="ghost"
						class="rounded-full text-destructive hover:text-destructive"
						onclick={() => (confirmingDelete = true)}
					>
						<Trash2 class="size-4" />
						{m['media.delete_shelf']({})}
					</Button>
				</div>
			</div>
		</div>

		{#if documents.loading}
			<div class="flex justify-center py-20 text-muted-foreground">
				<LoaderCircle class="size-6 animate-spin" aria-label={m['media.loading']({})} />
			</div>
		{:else if documents.items.length === 0}
			<div class="rounded-xl border border-dashed py-16 text-center text-muted-foreground">
				<p class="px-6">{m['media.empty_shelf']({})}</p>
				<Button variant="outline" class="mt-4 rounded-full" onclick={() => (adding = true)}>
					<Plus class="size-4" />
					{m['media.add_documents']({})}
				</Button>
			</div>
		{:else}
			<ul class="divide-y rounded-xl border">
				{#each documents.items as file (file.id)}
					{@const Icon = isBook(file) ? BookOpen : FileText}
					<li
						class="group flex items-center gap-1 pr-2 transition-colors first:rounded-t-xl last:rounded-b-xl hover:bg-accent/60"
					>
						<a
							href="/user/documents/{file.id}"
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
								<span class="block text-xs text-muted-foreground">{formatBytes(file.size)}</span>
							</span>
						</a>
						<FileMenu
							{file}
							onChanged={(changed) => documents.replace(changed)}
							onDeleted={(deleted) => documents.drop(deleted.id)}
						>
							{#snippet items(item)}
								<DropdownMenu.Item class={item} onSelect={() => remove(file)}>
									<X class="size-4" />
									{m['media.remove_from_shelf']({})}
								</DropdownMenu.Item>
							{/snippet}
						</FileMenu>
					</li>
				{/each}
			</ul>
			{#if documents.hasMore}
				<div
					use:whenVisible={documents.loadMore}
					class="flex justify-center py-6 text-muted-foreground"
				>
					{#if documents.loadingMore}<LoaderCircle class="size-5 animate-spin" />{/if}
				</div>
			{/if}
		{/if}
	{/if}
</div>

<ScrollToTop />

<PickFilesDialog
	bind:open={adding}
	media="document"
	title={m['media.add_documents']({})}
	submitLabel={m['media.add']({})}
	onPick={add}
/>

<PlaylistNameDialog
	bind:open={renaming}
	title={m['media.rename']({})}
	initial={shelf?.name ?? ''}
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
				{m['media.delete_shelf']({})}
			</Dialog.Title>
			<Dialog.Description class="mt-2 text-sm text-muted-foreground">
				{m['media.delete_shelf_confirm']({ name: shelf?.name ?? '' })}
			</Dialog.Description>
			<div class="mt-6 flex justify-end gap-2">
				<Button variant="ghost" disabled={deleting} onclick={() => (confirmingDelete = false)}>
					{m['media.cancel']({})}
				</Button>
				<Button variant="destructive" disabled={deleting} onclick={removeShelf}>
					{#if deleting}<LoaderCircle class="size-4 animate-spin" />{/if}
					{m['media.delete_shelf']({})}
				</Button>
			</div>
		</Dialog.Content>
	</Dialog.Portal>
</Dialog.Root>
