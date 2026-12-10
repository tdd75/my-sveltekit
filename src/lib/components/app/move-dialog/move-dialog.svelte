<script lang="ts">
	import { Dialog } from 'bits-ui';
	import { ChevronRight, Folder as FolderIcon, X } from '@lucide/svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import { folderService, type Folder } from '#lib/services/file.js';
	import * as m from '#lib/paraglide/messages.js';

	interface Props {
		open: boolean;
		/** Folder the items are in now. */
		from: number | null;
		/** Folders being moved, which cannot become their own destination. */
		movingFolderIds: number[];
		count: number;
		/** Items come from several folders (search results), so any destination is a move. */
		anywhere?: boolean;
		/** Wording for picking a folder for something other than a move. */
		title?: string;
		description?: string;
		confirmLabel?: string;
		onMove: (target: { id: number | null; name: string }) => void;
	}

	let {
		open = $bindable(),
		from,
		movingFolderIds,
		count,
		anywhere = false,
		title = m['files.move']({}),
		description = m['files.selected']({ count }),
		confirmLabel = m['files.move_here']({}),
		onMove
	}: Props = $props();

	let browseId = $state<number | null>(null);
	let path = $state<{ id: number; name: string }[]>([]);
	let folders = $state<Folder[]>([]);
	let loading = $state(false);
	let error = $state('');
	let loadId = 0;

	const rootName = m['files.my_files']({});
	const here = $derived(path.at(-1)?.name ?? rootName);

	async function browse(id: number | null) {
		const current = ++loadId;
		browseId = id;
		loading = true;
		error = '';
		try {
			const [list, folder] = await Promise.all([
				folderService.list(id),
				id === null ? Promise.resolve(null) : folderService.get(id)
			]);
			if (current !== loadId) return;
			folders = list;
			path = folder?.path ?? [];
		} catch (err) {
			if (current === loadId) error = err instanceof Error ? err.message : String(err);
		} finally {
			if (current === loadId) loading = false;
		}
	}

	$effect(() => {
		if (open) browse(from);
	});

	function confirm() {
		open = false;
		onMove({ id: browseId, name: here });
	}
</script>

<Dialog.Root bind:open>
	<Dialog.Portal>
		<Dialog.Overlay class="fixed inset-0 z-[60] bg-black/50" />
		<Dialog.Content
			class="fixed top-1/2 left-1/2 z-[60] flex max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 flex-col rounded-lg border bg-background shadow-xl outline-none"
		>
			<div class="flex items-center justify-between gap-4 border-b p-4">
				<div class="min-w-0">
					<Dialog.Title class="text-lg font-semibold">{title}</Dialog.Title>
					<Dialog.Description class="text-sm text-muted-foreground">
						{description}
					</Dialog.Description>
				</div>
				<Dialog.Close
					class="flex size-8 shrink-0 items-center justify-center rounded-md hover:bg-accent"
					aria-label={m['files.close']({})}
				>
					<X class="size-4" />
				</Dialog.Close>
			</div>
			<nav
				class="flex items-center gap-1 overflow-x-auto border-b px-4 py-2 text-sm whitespace-nowrap"
				aria-label={m['files.location']({})}
			>
				<button
					type="button"
					class="rounded px-1.5 py-0.5 hover:bg-accent"
					onclick={() => browse(null)}
				>
					{rootName}
				</button>
				{#each path as crumb (crumb.id)}
					<ChevronRight class="size-4 shrink-0 text-muted-foreground" />
					<button
						type="button"
						class="max-w-40 truncate rounded px-1.5 py-0.5 hover:bg-accent"
						onclick={() => browse(crumb.id)}
					>
						{crumb.name}
					</button>
				{/each}
			</nav>
			<ul class="min-h-48 flex-1 overflow-y-auto p-2" aria-busy={loading}>
				{#if error}
					<li class="p-3 text-sm text-destructive">{error}</li>
				{:else if !loading && folders.length === 0}
					<li class="p-6 text-center text-sm text-muted-foreground">
						{m['files.no_subfolders']({})}
					</li>
				{/if}
				{#each folders as folder (folder.id)}
					{@const blocked = movingFolderIds.includes(folder.id)}
					<li>
						<button
							type="button"
							class="flex w-full items-center gap-3 rounded-md px-3 py-2 text-left text-sm hover:bg-accent disabled:pointer-events-none disabled:opacity-50"
							disabled={blocked}
							onclick={() => browse(folder.id)}
						>
							<FolderIcon class="size-5 shrink-0 fill-current text-muted-foreground" />
							<span class="min-w-0 flex-1 truncate">{folder.name}</span>
							<ChevronRight class="size-4 shrink-0 text-muted-foreground" />
						</button>
					</li>
				{/each}
			</ul>
			<div class="flex justify-end gap-2 border-t p-4">
				<Button variant="ghost" onclick={() => (open = false)}>{m['files.cancel']({})}</Button>
				<Button disabled={loading || (!anywhere && browseId === from)} onclick={confirm}>
					{confirmLabel}
				</Button>
			</div>
		</Dialog.Content>
	</Dialog.Portal>
</Dialog.Root>
