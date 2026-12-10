<script lang="ts">
	import { onDestroy, untrack } from 'svelte';
	import { Dialog } from 'bits-ui';
	import { BookOpen, FileText, LoaderCircle, Search, X } from '@lucide/svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import TrackArt from '#lib/components/app/media-player/track-art.svelte';
	import { PagedFiles, whenVisible } from '#lib/paged-files.svelte.js';
	import { fileService } from '#lib/services/file.js';
	import { titleOf } from '#lib/stores/player.svelte.js';
	import * as m from '#lib/paraglide/messages.js';

	let {
		open = $bindable(false),
		media,
		title,
		submitLabel,
		single = false,
		onPick
	}: {
		open?: boolean;
		media: 'audio' | 'document' | 'image' | 'video';
		/** Picking a file replaces the earlier pick. */
		single?: boolean;
		title: string;
		submitLabel: string;
		onPick: (ids: number[]) => Promise<void>;
	} = $props();

	const PAGE_SIZE = 50;

	let picked = $state<number[]>([]);
	let saving = $state(false);
	let error = $state('');

	const files = new PagedFiles(
		(page, query) => fileService.list(page, PAGE_SIZE, 'name', query, null, '', media),
		PAGE_SIZE
	);

	onDestroy(() => files.destroy());

	$effect(() => {
		if (!open) return;
		error = '';
		picked = [];
		untrack(() => files.reset());
	});

	function toggle(id: number) {
		if (picked.includes(id)) picked = picked.filter((other) => other !== id);
		else picked = single ? [id] : [...picked, id];
	}

	async function submit() {
		saving = true;
		error = '';
		try {
			await onPick(picked);
			open = false;
		} catch (err) {
			error = err instanceof Error ? err.message : String(err);
		} finally {
			saving = false;
		}
	}
</script>

<Dialog.Root bind:open>
	<Dialog.Portal>
		<Dialog.Overlay class="fixed inset-0 z-[60] bg-black/50" />
		<Dialog.Content
			class="fixed top-1/2 left-1/2 z-[60] flex h-[min(40rem,calc(100dvh-2rem))] w-[calc(100vw-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 flex-col rounded-lg border bg-background shadow-xl outline-none"
		>
			<div class="flex items-center justify-between gap-4 border-b p-4">
				<Dialog.Title class="text-lg font-semibold">{title}</Dialog.Title>
				<Dialog.Close
					class="flex size-8 shrink-0 items-center justify-center rounded-md hover:bg-accent"
					aria-label={m['files.close']({})}
				>
					<X class="size-4" />
				</Dialog.Close>
			</div>

			<label class="relative mx-4 mt-3 flex items-center">
				<Search class="pointer-events-none absolute left-2.5 size-4 text-muted-foreground" />
				<input
					type="search"
					class="h-9 w-full rounded-md border bg-background pr-3 pl-8 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
					placeholder={m['files.search']({})}
					aria-label={m['files.search']({})}
					value={files.query}
					oninput={(event) => files.search(event.currentTarget.value)}
				/>
			</label>
			<ul class="min-h-0 flex-1 overflow-y-auto p-2" aria-busy={files.loading}>
				{#each files.items as file (file.id)}
					{@const Icon = /epub/i.test(file.content_type) ? BookOpen : FileText}
					<li>
						<label
							class="flex cursor-pointer items-center gap-3 rounded-md px-2 py-1.5 text-sm hover:bg-accent"
						>
							<input
								type="checkbox"
								class="size-4 shrink-0 accent-primary"
								checked={picked.includes(file.id)}
								onchange={() => toggle(file.id)}
							/>
							{#if media === 'audio'}
								<TrackArt {file} class="size-8 shrink-0 rounded" iconClass="size-4" />
							{:else}
								<span
									class="flex size-8 shrink-0 items-center justify-center overflow-hidden rounded bg-muted text-muted-foreground"
								>
									{#if file.thumbnail_url}
										<img src={file.thumbnail_url} alt="" class="size-full object-cover" />
									{:else}
										<Icon class="size-4" />
									{/if}
								</span>
							{/if}
							<span class="min-w-0 flex-1 truncate">
								{media === 'audio' ? titleOf(file) : file.name}
							</span>
						</label>
					</li>
				{:else}
					{#if !files.loading}
						<li class="p-6 text-center text-sm text-muted-foreground">
							{m['media.no_results']({})}
						</li>
					{/if}
				{/each}
				{#if files.loading || files.hasMore}
					<li
						use:whenVisible={files.loadMore}
						class="flex justify-center py-3 text-muted-foreground"
					>
						<LoaderCircle class="size-4 animate-spin" />
					</li>
				{/if}
			</ul>

			{#if error}
				<p class="px-4 pb-2 text-sm text-destructive">{error}</p>
			{/if}
			<div class="flex items-center justify-end gap-2 border-t p-4">
				<span class="mr-auto text-sm text-muted-foreground">
					{m['files.selected']({ count: picked.length })}
				</span>
				<Button variant="ghost" onclick={() => (open = false)}>{m['files.cancel']({})}</Button>
				<Button disabled={saving || picked.length === 0} onclick={submit}>
					{#if saving}<LoaderCircle class="size-4 animate-spin" />{/if}
					{submitLabel}
				</Button>
			</div>
		</Dialog.Content>
	</Dialog.Portal>
</Dialog.Root>
