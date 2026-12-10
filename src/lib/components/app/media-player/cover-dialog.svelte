<script lang="ts">
	import { Dialog } from 'bits-ui';
	import { onDestroy } from 'svelte';
	import { ImageUp, LoaderCircle, Search, X } from '@lucide/svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import { PagedFiles, whenVisible } from '#lib/paged-files.svelte.js';
	import { fileService, type StoredFile } from '#lib/services/file.js';
	import { player, titleOf } from '#lib/stores/player.svelte.js';
	import * as m from '#lib/paraglide/messages.js';

	const PAGE_SIZE = 30;

	let { open = $bindable(false), file }: { open?: boolean; file: StoredFile } = $props();

	const photos = new PagedFiles(
		(page, query) => fileService.list(page, PAGE_SIZE, '-created_at', query, null, '', 'image'),
		PAGE_SIZE
	);
	let input = $state<HTMLInputElement>();
	let saving = $state(false);
	let error = $state('');

	$effect(() => {
		if (!open) return;
		error = '';
		photos.reset();
	});

	onDestroy(() => photos.destroy());

	async function pick(picture: File | StoredFile) {
		saving = true;
		error = '';
		try {
			await player.setCover(file, picture);
			open = false;
		} catch {
			error = m['media.cover_failed']({});
		} finally {
			saving = false;
		}
	}

	function onFile(event: Event & { currentTarget: HTMLInputElement }) {
		const picture = event.currentTarget.files?.[0];
		event.currentTarget.value = '';
		if (picture) pick(picture);
	}
</script>

<Dialog.Root bind:open>
	<Dialog.Portal>
		<Dialog.Overlay class="fixed inset-0 z-[60] bg-black/50" />
		<Dialog.Content
			class="fixed top-1/2 left-1/2 z-[60] flex max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 flex-col rounded-lg border bg-background shadow-xl outline-none"
		>
			<div class="flex items-center justify-between gap-4 border-b p-4">
				<div class="min-w-0">
					<Dialog.Title class="text-lg font-semibold">{m['media.cover_title']({})}</Dialog.Title>
					<Dialog.Description class="truncate text-sm text-muted-foreground">
						{m['media.cover_description']({ name: titleOf(file) })}
					</Dialog.Description>
				</div>
				<Dialog.Close
					class="flex size-8 shrink-0 items-center justify-center rounded-md hover:bg-accent"
					aria-label={m['media.close']({})}
				>
					<X class="size-4" />
				</Dialog.Close>
			</div>

			<div class="space-y-3 border-b p-4">
				<input
					bind:this={input}
					type="file"
					accept="image/jpeg,image/png,image/webp,image/gif"
					class="hidden"
					onchange={onFile}
				/>
				<Button class="w-full" disabled={saving} onclick={() => input?.click()}>
					<ImageUp class="size-4" />
					{m['media.cover_from_device']({})}
				</Button>
				<label class="relative flex items-center">
					<Search class="pointer-events-none absolute left-2.5 size-4 text-muted-foreground" />
					<input
						type="search"
						class="h-9 w-full rounded-md border bg-background pr-3 pl-8 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
						placeholder={m['media.search_photos']({})}
						aria-label={m['media.search_photos']({})}
						value={photos.query}
						oninput={(event) => photos.search(event.currentTarget.value)}
					/>
				</label>
				{#if error}<p class="text-sm text-destructive">{error}</p>{/if}
			</div>

			<div class="relative min-h-48 flex-1 overflow-y-auto p-4" aria-busy={photos.loading}>
				<p class="mb-3 text-sm font-medium text-muted-foreground">
					{m['media.cover_from_library']({})}
				</p>
				{#if photos.loading}
					<div class="flex justify-center py-10 text-muted-foreground">
						<LoaderCircle class="size-5 animate-spin" aria-label={m['media.loading']({})} />
					</div>
				{:else if photos.items.length === 0}
					<p class="py-10 text-center text-sm text-muted-foreground">
						{photos.query ? m['media.no_results']({}) : m['media.empty_photos']({})}
					</p>
				{:else}
					<div class="grid grid-cols-3 gap-2 sm:grid-cols-4">
						{#each photos.items as photo (photo.id)}
							<button
								class="aspect-square overflow-hidden rounded-md bg-muted outline-none hover:opacity-80 focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none"
								title={photo.name}
								aria-label={photo.name}
								disabled={saving}
								onclick={() => pick(photo)}
							>
								<img
									src={photo.thumbnail_url ?? photo.preview_url}
									alt=""
									loading="lazy"
									class="size-full object-cover"
								/>
							</button>
						{/each}
					</div>
					{#if photos.hasMore}
						<div use:whenVisible={photos.loadMore} class="flex justify-center py-4">
							{#if photos.loadingMore}
								<LoaderCircle class="size-5 animate-spin text-muted-foreground" />
							{/if}
						</div>
					{/if}
				{/if}
				{#if saving}
					<div
						class="absolute inset-0 flex items-center justify-center gap-2 bg-background/80 text-sm"
					>
						<LoaderCircle class="size-5 animate-spin" />
						{m['media.cover_saving']({})}
					</div>
				{/if}
			</div>
		</Dialog.Content>
	</Dialog.Portal>
</Dialog.Root>
