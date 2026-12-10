<!-- Every photo album or video collection, as cards built from their latest files. -->
<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import GroupTabs from './group-tabs.svelte';
	import PageTitle from './page-title.svelte';
	import PlaylistNameDialog from './playlist-name-dialog.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import { GROUPS, type GroupKind } from '#lib/media-groups.js';
	import { playlistService, type Playlist } from '#lib/services/playlist.js';
	import type { StoredFile } from '#lib/services/file.js';
	import * as m from '#lib/paraglide/messages.js';
	import { Clapperboard, Images, LoaderCircle, Plus } from '@lucide/svelte';

	let { kind }: { kind: GroupKind } = $props();

	const group = $derived(GROUPS[kind]);
	const Icon = $derived(kind === 'album' ? Images : Clapperboard);

	let groups = $state<Playlist[]>([]);
	let loading = $state(true);
	let error = $state('');
	let creating = $state(false);

	onMount(() => {
		playlistService
			.list(kind)
			.then((list) => (groups = list))
			.catch((err) => (error = err.message))
			.finally(() => (loading = false));
	});

	async function create(name: string) {
		const created = await playlistService.create(name, kind);
		await goto(`${group.listHref}/${created.id}`);
	}

	// Videos without a thumbnail have no still to show, so they fall back to the icon.
	const thumb = (file: StoredFile) =>
		file.thumbnail_url ?? (kind === 'album' ? file.preview_url : null);
</script>

<PageTitle parts={[group.groups(), group.section()]} />

<div class="app-container min-h-[calc(100vh-8rem)] pt-6 pb-24 sm:py-12">
	<div class="mb-6 flex flex-wrap items-end justify-between gap-4">
		<h1 class="text-2xl font-bold sm:text-3xl">{group.section()}</h1>
		<Button class="rounded-full px-5 shadow-sm" onclick={() => (creating = true)}>
			<Plus class="size-4" />
			{group.newGroup()}
		</Button>
	</div>
	<GroupTabs {kind} />

	{#if loading}
		<div class="flex justify-center py-20 text-muted-foreground">
			<LoaderCircle class="size-6 animate-spin" aria-label={m['media.loading']({})} />
		</div>
	{:else if error}
		<p class="py-10 text-center text-destructive">{error}</p>
	{:else if groups.length === 0}
		<button
			class="flex h-40 w-full flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
			onclick={() => (creating = true)}
		>
			<Plus class="size-6" />
			<span class="text-sm">{group.noGroups()}</span>
		</button>
	{:else}
		<div
			class="grid gap-x-4 gap-y-6 {kind === 'album'
				? 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5'
				: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'}"
		>
			{#each groups as item (item.id)}
				{@const covers = (item.recent ?? []).map(thumb).filter((url) => !!url)}
				<a href="{group.listHref}/{item.id}" class="group flex flex-col gap-2">
					{#if kind === 'album'}
						<!-- Up to four of the latest photos, side by side. -->
						<span
							class="grid aspect-square overflow-hidden rounded-xl bg-muted text-muted-foreground {covers.length >
							1
								? 'grid-cols-2 grid-rows-2 gap-0.5'
								: ''}"
						>
							{#each covers.slice(0, covers.length > 1 ? 4 : 1) as url, index (index)}
								<img
									src={url}
									alt=""
									loading="lazy"
									class="size-full object-cover transition-transform duration-300 group-hover:scale-105 {covers.length ===
										3 && index === 0
										? 'row-span-2'
										: ''}"
								/>
							{:else}
								<span class="flex items-center justify-center"><Icon class="size-10" /></span>
							{/each}
						</span>
					{:else}
						<!-- The latest video, with the next ones peeking out behind it. -->
						<span class="relative pt-2">
							<span class="absolute inset-x-4 top-0 h-4 rounded-t-xl bg-muted-foreground/25"></span>
							<span class="absolute inset-x-2 top-1 h-4 rounded-t-xl bg-muted-foreground/40"></span>
							<span
								class="relative flex aspect-video items-center justify-center overflow-hidden rounded-xl bg-muted text-muted-foreground"
							>
								{#if covers[0]}
									<img
										src={covers[0]}
										alt=""
										loading="lazy"
										class="size-full object-cover transition-transform duration-300 group-hover:scale-105"
									/>
								{:else}
									<Icon class="size-10" />
								{/if}
								<span
									class="absolute right-2 bottom-2 rounded-md bg-black/70 px-1.5 py-0.5 text-xs font-medium text-white"
								>
									{group.count(item.track_count)}
								</span>
							</span>
						</span>
					{/if}
					<span class="min-w-0 px-0.5">
						<span class="block truncate font-medium group-hover:underline">{item.name}</span>
						{#if kind === 'album'}
							<span class="block text-xs text-muted-foreground">
								{group.count(item.track_count)}
							</span>
						{/if}
					</span>
				</a>
			{/each}
		</div>
	{/if}
</div>

<PlaylistNameDialog
	bind:open={creating}
	title={group.newGroup()}
	submitLabel={m['media.create']({})}
	onSubmit={create}
/>
