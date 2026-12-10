<script lang="ts">
	import { onDestroy } from 'svelte';
	import { Dialog } from 'bits-ui';
	import { LoaderCircle, Search, X } from '@lucide/svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import TrackArt from '#lib/components/app/media-player/track-art.svelte';
	import { PagedFiles, whenVisible } from '#lib/paged-files.svelte.js';
	import { fileService, type CoverScope } from '#lib/services/file.js';
	import { coverFinder } from '#lib/stores/cover-finder.svelte.js';
	import { titleOf } from '#lib/stores/player.svelte.js';
	import * as m from '#lib/paraglide/messages.js';

	let { open = $bindable(false) }: { open?: boolean } = $props();

	const PAGE_SIZE = 50;

	let scope = $state<CoverScope>('missing');
	let picked = $state<number[]>([]);
	let starting = $state(false);
	let error = $state('');

	const songs = new PagedFiles(
		(page, query) => fileService.list(page, PAGE_SIZE, 'name', query, null, '', 'audio'),
		PAGE_SIZE
	);

	onDestroy(() => songs.destroy());

	const options = $derived([
		{ value: 'missing' as const, label: m['media.covers_missing']({}) },
		{ value: 'all' as const, label: m['media.covers_all']({}) },
		{ value: 'selected' as const, label: m['media.covers_selected']({}) }
	]);

	$effect(() => {
		if (open) {
			error = '';
			picked = [];
		}
	});

	let loaded = false;
	$effect(() => {
		if (open && scope === 'selected' && !loaded) {
			loaded = true;
			songs.load();
		}
	});

	function toggle(id: number) {
		picked = picked.includes(id) ? picked.filter((other) => other !== id) : [...picked, id];
	}

	async function start() {
		starting = true;
		error = '';
		try {
			await coverFinder.start(() =>
				fileService.findCovers(scope, scope === 'selected' ? picked : [])
			);
			open = false;
		} catch (err) {
			error = err instanceof Error ? err.message : String(err);
		} finally {
			starting = false;
		}
	}
</script>

<Dialog.Root bind:open>
	<Dialog.Portal>
		<Dialog.Overlay class="fixed inset-0 z-50 bg-black/50" />
		<Dialog.Content
			class="fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 flex-col rounded-lg border bg-background shadow-xl outline-none"
		>
			<div class="flex items-center justify-between gap-4 border-b p-4">
				<div class="min-w-0">
					<Dialog.Title class="text-lg font-semibold">{m['media.find_covers']({})}</Dialog.Title>
					<Dialog.Description class="text-sm text-muted-foreground">
						{m['media.find_covers_hint']({})}
					</Dialog.Description>
				</div>
				<Dialog.Close
					class="flex size-8 shrink-0 items-center justify-center rounded-md hover:bg-accent"
					aria-label={m['files.close']({})}
				>
					<X class="size-4" />
				</Dialog.Close>
			</div>

			<div class="space-y-1 p-4">
				{#each options as option (option.value)}
					<label
						class="flex cursor-pointer items-center gap-3 rounded-md px-3 py-2 text-sm hover:bg-accent"
					>
						<input
							type="radio"
							name="cover-scope"
							class="size-4 accent-primary"
							value={option.value}
							bind:group={scope}
						/>
						{option.label}
					</label>
				{/each}
			</div>

			{#if scope === 'selected'}
				<div class="flex min-h-0 flex-1 flex-col border-t">
					<label class="relative mx-4 mt-3 flex items-center">
						<Search class="pointer-events-none absolute left-2.5 size-4 text-muted-foreground" />
						<input
							type="search"
							class="h-9 w-full rounded-md border bg-background pr-3 pl-8 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
							placeholder={m['media.search_music']({})}
							aria-label={m['media.search_music']({})}
							value={songs.query}
							oninput={(event) => songs.search(event.currentTarget.value)}
						/>
					</label>
					<ul class="min-h-48 flex-1 overflow-y-auto p-2" aria-busy={songs.loading}>
						{#each songs.items as song (song.id)}
							<li>
								<label
									class="flex cursor-pointer items-center gap-3 rounded-md px-2 py-1.5 text-sm hover:bg-accent"
								>
									<input
										type="checkbox"
										class="size-4 shrink-0 accent-primary"
										checked={picked.includes(song.id)}
										onchange={() => toggle(song.id)}
									/>
									<TrackArt file={song} class="size-8 shrink-0 rounded" iconClass="size-4" />
									<span class="min-w-0 flex-1 truncate">{titleOf(song)}</span>
								</label>
							</li>
						{:else}
							{#if !songs.loading}
								<li class="p-6 text-center text-sm text-muted-foreground">
									{m['media.no_results']({})}
								</li>
							{/if}
						{/each}
						{#if songs.loading || songs.hasMore}
							<li
								use:whenVisible={songs.loadMore}
								class="flex justify-center py-3 text-muted-foreground"
							>
								<LoaderCircle class="size-4 animate-spin" />
							</li>
						{/if}
					</ul>
				</div>
			{/if}

			{#if error}
				<p class="px-4 pb-2 text-sm text-destructive">{error}</p>
			{/if}
			<div class="flex items-center justify-end gap-2 border-t p-4">
				{#if scope === 'selected'}
					<span class="mr-auto text-sm text-muted-foreground">
						{m['files.selected']({ count: picked.length })}
					</span>
				{/if}
				<Button variant="ghost" onclick={() => (open = false)}>{m['files.cancel']({})}</Button>
				<Button
					disabled={starting ||
						coverFinder.running ||
						(scope === 'selected' && picked.length === 0)}
					onclick={start}
				>
					{m['media.find_covers_start']({})}
				</Button>
			</div>
		</Dialog.Content>
	</Dialog.Portal>
</Dialog.Root>
