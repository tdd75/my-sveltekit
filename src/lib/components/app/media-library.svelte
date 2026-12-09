<script lang="ts">
	import PageTitle from '#lib/components/app/page-title.svelte';
	import ScrollToTop from '#lib/components/app/scroll-to-top.svelte';
	import SidePlayer from '#lib/components/app/media-player/side-player.svelte';
	import { onDestroy, untrack } from 'svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import { fileService, type StoredFile } from '#lib/services/file.js';
	import { player, titleOf } from '#lib/stores/player.svelte.js';
	import { formatBytes } from '#lib/utils.js';
	import * as m from '#lib/paraglide/messages.js';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import { Clapperboard, LoaderCircle, Music, Pause, Play, Search, X } from '@lucide/svelte';

	const PAGE_SIZE = 50;

	let { tab }: { tab: 'audio' | 'video' } = $props();
	const track = $derived(player.track);

	let items = $state<StoredFile[]>([]);
	let count = $state(0);
	let loading = $state(true);
	let loadingMore = $state(false);
	let query = $state('');
	let searchTimer: ReturnType<typeof setTimeout>;
	let loadId = 0;

	async function load(reset = true) {
		const id = ++loadId;
		const nextPage = reset ? 1 : Math.floor(items.length / PAGE_SIZE) + 1;
		if (reset) loading = true;
		else loadingMore = true;
		try {
			const list = await fileService.list(nextPage, PAGE_SIZE, 'name', query, null, '', tab);
			if (id !== loadId) return;
			items = reset ? list.items : [...items, ...list.items];
			count = list.count;
		} catch {
			if (id === loadId && reset) items = [];
		} finally {
			if (id === loadId) loading = loadingMore = false;
		}
	}

	$effect(() => {
		void tab;
		untrack(() => {
			query = '';
			load();
		});
	});

	function onSearch(value: string) {
		query = value;
		clearTimeout(searchTimer);
		searchTimer = setTimeout(() => load(), 250);
	}

	function clearSearch() {
		clearTimeout(searchTimer);
		query = '';
		load();
	}

	function loadMoreWhenVisible(node: HTMLElement) {
		const observer = new IntersectionObserver((entries) => {
			if (entries[0].isIntersecting && !loading && !loadingMore && items.length < count) {
				load(false);
			}
		});
		observer.observe(node);
		return { destroy: () => observer.disconnect() };
	}

	function onKeydown(event: KeyboardEvent) {
		const target = event.target as HTMLElement;
		if (event.code !== 'Space' || !track || player.video) return;
		if (target.closest('input, textarea, button, a, [contenteditable], [role="dialog"]')) return;
		event.preventDefault();
		player.toggle();
	}

	onDestroy(() => clearTimeout(searchTimer));

	function formatDate(value: string) {
		return new Date(value).toLocaleDateString(getLocale());
	}
</script>

<PageTitle parts={[tab === 'video' ? m['media.videos']({}) : m['media.music']({})]} />

<svelte:window onkeydown={onKeydown} />

<div class="app-container flex min-h-[calc(100vh-8rem)] items-start gap-8">
	<div class="min-w-0 flex-1 pt-6 pb-24 sm:py-12">
		<div class="mb-6 flex flex-wrap items-end justify-between gap-4">
			<div>
				<h1 class="text-2xl font-bold sm:text-3xl">
					{tab === 'video' ? m['media.videos']({}) : m['media.music']({})}
				</h1>
				<p class="mt-2 hidden text-muted-foreground sm:block">
					{tab === 'video' ? m['media.videos_description']({}) : m['media.music_description']({})}
				</p>
			</div>
		</div>

		<div class="mb-4 flex flex-wrap items-center gap-3">
			<label class="relative flex min-w-0 flex-1 items-center sm:max-w-sm">
				<Search class="pointer-events-none absolute left-2.5 size-4 text-muted-foreground" />
				<input
					type="search"
					class="h-9 w-full rounded-md border bg-background pr-8 pl-8 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-search-cancel-button]:hidden"
					placeholder={tab === 'video' ? m['media.search_videos']({}) : m['media.search_music']({})}
					aria-label={tab === 'video' ? m['media.search_videos']({}) : m['media.search_music']({})}
					value={query}
					oninput={(event) => onSearch(event.currentTarget.value)}
				/>
				{#if query}
					<button
						class="absolute right-2 text-muted-foreground hover:text-foreground"
						aria-label={m['media.clear_search']({})}
						onclick={clearSearch}
					>
						<X class="size-4" />
					</button>
				{/if}
			</label>
			{#if !loading && count > 0}
				<span class="text-sm text-muted-foreground">
					{tab === 'video'
						? count === 1
							? m['media.video_one']({})
							: m['media.video_count']({ count })
						: count === 1
							? m['media.track_one']({})
							: m['media.tracks']({ count })}
				</span>
				{#if tab === 'audio'}
					<Button
						size="sm"
						class="ml-auto rounded-full px-4"
						onclick={() => player.playTrack(items, 0)}
					>
						<Play class="size-4 fill-current" />
						{m['media.play_all']({})}
					</Button>
				{/if}
			{/if}
		</div>

		{#if loading}
			<div class="flex justify-center py-20 text-muted-foreground">
				<LoaderCircle class="size-6 animate-spin" aria-label={m['media.loading']({})} />
			</div>
		{:else if items.length === 0}
			{@const Icon = tab === 'video' ? Clapperboard : Music}
			<div
				class="flex flex-col items-center gap-4 rounded-xl border border-dashed py-20 text-center"
			>
				<span class="flex size-14 items-center justify-center rounded-full bg-muted">
					<Icon class="size-6 text-muted-foreground" />
				</span>
				<p class="max-w-sm px-6 text-muted-foreground">
					{#if query}
						{m['media.no_results']({})}
					{:else}
						{tab === 'video' ? m['media.empty_videos']({}) : m['media.empty_music']({})}
					{/if}
				</p>
				{#if !query}
					<Button variant="outline" href="/user/files">{m['media.go_files']({})}</Button>
				{/if}
			</div>
		{:else if tab === 'audio'}
			<ol class="divide-y rounded-xl border">
				{#each items as file, index (file.id)}
					{@const active = track?.id === file.id}
					<li>
						<button
							class="group flex w-full items-center gap-3 px-3 py-2.5 text-left transition-colors first:rounded-t-xl last:rounded-b-xl hover:bg-accent/60 sm:gap-4 sm:px-4 {active
								? 'bg-accent/60'
								: ''}"
							aria-current={active ? 'true' : undefined}
							onclick={() => (active ? player.toggle() : player.playTrack(items, index))}
						>
							<span
								class="flex size-10 shrink-0 items-center justify-center rounded-md bg-muted {active
									? 'text-primary'
									: 'text-muted-foreground'}"
							>
								{#if active && player.playing}
									<Play class="size-4 fill-current group-hover:hidden" />
									<Pause class="hidden size-4 fill-current group-hover:block" />
								{:else if active}
									<Play class="size-4 fill-current" />
								{:else}
									<Music class="size-4 group-hover:hidden" />
									<Play class="hidden size-4 fill-current group-hover:block" />
								{/if}
							</span>
							<span class="min-w-0 flex-1">
								<span class="block truncate text-sm font-medium" class:text-primary={active}>
									{titleOf(file)}
								</span>
								<span class="block truncate text-xs text-muted-foreground">{file.name}</span>
							</span>
						</button>
					</li>
				{/each}
			</ol>
		{:else}
			<div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
				{#each items as file (file.id)}
					<button
						class="group flex flex-col gap-2 text-left"
						onclick={() => player.openVideo(items, file)}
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
				{/each}
			</div>
		{/if}

		{#if items.length < count}
			<div use:loadMoreWhenVisible class="flex justify-center py-6 text-muted-foreground">
				{#if loadingMore}<LoaderCircle class="size-5 animate-spin" />{/if}
			</div>
		{/if}
	</div>
	{#if tab === 'audio'}<SidePlayer />{/if}
</div>

<ScrollToTop />
