<script lang="ts" module>
	import type { Playlist as CachedShelf } from '#lib/services/playlist.js';
	import type { StoredFile as CachedFile } from '#lib/services/file.js';

	// What was shown last time, so coming back from a book shows the shelves at once.
	let cache: { shelves: CachedShelf[]; recent: CachedFile[] } | null = null;
</script>

<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import BookshelfRow from '#lib/components/app/bookshelf-row.svelte';
	import DocumentTabs from '#lib/components/app/document-tabs.svelte';
	import PageTitle from '#lib/components/app/page-title.svelte';
	import PlaylistNameDialog from '#lib/components/app/playlist-name-dialog.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import { forgetRead, recentReads } from '#lib/components/app/reader/reader-prefs.svelte.js';
	import { fileService, type StoredFile } from '#lib/services/file.js';
	import { playlistService, type Playlist } from '#lib/services/playlist.js';
	import * as m from '#lib/paraglide/messages.js';
	import { Clock, Library, LoaderCircle, Plus } from '@lucide/svelte';

	let shelves = $state<Playlist[]>(cache?.shelves ?? []);
	let recent = $state<StoredFile[]>(cache?.recent ?? []);
	let loading = $state(!cache);
	let error = $state('');
	let creating = $state(false);

	// Both rows load together, so the page fills in once instead of shifting as each arrives.
	onMount(async () => {
		try {
			[shelves, recent] = await Promise.all([playlistService.list('shelf'), loadRecent()]);
			cache = { shelves, recent };
			error = '';
		} catch (err) {
			if (!cache) error = (err as Error).message;
		} finally {
			loading = false;
		}
	});

	async function loadRecent() {
		const ids = recentReads();
		const results = await Promise.allSettled(ids.map((id) => fileService.get(id)));
		return results.flatMap((result, index) => {
			if (result.status === 'fulfilled') return [result.value];
			forgetRead(ids[index]);
			return [];
		});
	}

	async function create(name: string) {
		const shelf = await playlistService.create(name, 'shelf');
		await goto(`/user/documents/shelves/${shelf.id}`);
	}

	const read = (file: StoredFile) => `/user/documents/${file.id}`;
	const count = (n: number) =>
		n === 1 ? m['media.document_one']({}) : m['media.document_count']({ count: n });
</script>

<PageTitle parts={[m['media.shelves']({}), m['media.documents']({})]} />

<div class="app-container min-h-[calc(100vh-8rem)] pt-6 pb-24 sm:py-12">
	<div class="mb-6 flex flex-wrap items-end justify-between gap-4">
		<div>
			<h1 class="text-2xl font-bold sm:text-3xl">{m['media.documents']({})}</h1>
			<p class="mt-2 hidden text-muted-foreground sm:block">
				{m['media.documents_description']({})}
			</p>
		</div>
		<Button class="rounded-full px-5 shadow-sm" onclick={() => (creating = true)}>
			<Plus class="size-4" />
			{m['media.new_shelf']({})}
		</Button>
	</div>
	<DocumentTabs />

	{#if loading}
		<div class="flex justify-center py-20 text-muted-foreground">
			<LoaderCircle class="size-6 animate-spin" aria-label={m['media.loading']({})} />
		</div>
	{:else if error}
		<p class="py-10 text-center text-destructive">{error}</p>
	{:else}
		<div class="space-y-8">
			{#if recent.length > 0}
				<BookshelfRow title={m['media.recent_reads']({})} books={recent} bookHref={read} empty="">
					{#snippet icon()}<Clock class="size-4 text-muted-foreground" />{/snippet}
				</BookshelfRow>
			{/if}
			{#each shelves as shelf (shelf.id)}
				<BookshelfRow
					title={shelf.name}
					subtitle={count(shelf.track_count)}
					href="/user/documents/shelves/{shelf.id}"
					books={shelf.recent ?? []}
					bookHref={read}
					empty={m['media.empty_shelf']({})}
				>
					{#snippet icon()}<Library class="size-4 text-muted-foreground" />{/snippet}
				</BookshelfRow>
			{/each}
			{#if shelves.length === 0}
				<button
					class="flex h-36 w-full flex-col items-center justify-center gap-2 rounded-md border-2 border-dashed text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
					onclick={() => (creating = true)}
				>
					<Plus class="size-6" />
					<span class="text-sm">{m['media.no_shelves']({})}</span>
				</button>
			{/if}
		</div>
	{/if}
</div>

<PlaylistNameDialog
	bind:open={creating}
	title={m['media.new_shelf']({})}
	submitLabel={m['media.create']({})}
	onSubmit={create}
/>
