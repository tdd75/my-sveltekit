<script lang="ts">
	// A file's details with every action a file has, opened from the media pages.
	import { Dialog } from 'bits-ui';
	import { Download, FolderInput, Pencil, Share2, Trash2, X } from '@lucide/svelte';
	import ShareDialog, { type ShareTarget } from './share-dialog.svelte';
	import DeleteFileDialog from './delete-file-dialog.svelte';
	import RenameFileDialog from './rename-file-dialog.svelte';
	import { MoveDialog } from './move-dialog/index.js';
	import { fileService, folderService, type StoredFile } from '#lib/services/file.js';
	import { formatBytes } from '#lib/utils.js';
	import * as m from '#lib/paraglide/messages.js';
	import { getLocale } from '#lib/paraglide/runtime.js';

	interface Props {
		/** File being shown; null when closed. */
		file: StoredFile | null;
		onChanged: (file: StoredFile) => void;
		onDeleted: (file: StoredFile) => void;
	}

	let { file = $bindable(), onChanged, onDeleted }: Props = $props();

	let path = $state<{ id: number; name: string }[]>([]);
	let error = $state('');
	let renaming = $state<StoredFile | null>(null);
	let deleting = $state<StoredFile | null>(null);
	let moving = $state(false);
	let sharing = $state<ShareTarget | null>(null);

	const folderId = $derived(file?.folder_id ?? null);

	$effect(() => {
		const id = folderId;
		const open = file !== null;
		path = [];
		error = '';
		if (!open || id === null) return;
		let current = true;
		folderService
			.get(id)
			.then((folder) => current && (path = folder.path ?? [folder]))
			.catch(() => {});
		return () => (current = false);
	});

	function changed(updated: StoredFile) {
		file = { ...file!, ...updated };
		onChanged(file);
	}

	async function download() {
		if (!file) return;
		try {
			window.location.href = await fileService.downloadUrl(file.id);
		} catch (err) {
			error = err instanceof Error ? err.message : String(err);
		}
	}

	async function move(target: { id: number | null }) {
		if (!file) return;
		error = '';
		try {
			await fileService.move([file.id], [], target.id);
			changed({ ...file, folder_id: target.id });
		} catch (err) {
			error = err instanceof Error ? err.message : String(err);
		}
	}

	function deleted(target: StoredFile) {
		file = null;
		onDeleted(target);
	}

	const folderHref = (id: number | null) =>
		id === null ? '/user/files' : `/user/files?folder=${id}`;
	const action =
		'flex flex-col items-center gap-1.5 rounded-md py-2 text-xs transition-colors hover:bg-accent';
</script>

<Dialog.Root open={file !== null} onOpenChange={(open) => !open && (file = null)}>
	<Dialog.Portal>
		<Dialog.Overlay class="fixed inset-0 z-[60] bg-black/50" />
		<Dialog.Content
			class="fixed top-1/2 left-1/2 z-[60] w-[calc(100vw-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-lg border bg-background p-6 text-foreground shadow-xl outline-none"
			onOpenAutoFocus={(event) => event.preventDefault()}
		>
			{#if file}
				<div class="flex items-start gap-4">
					{#if file.thumbnail_url}
						<img
							src={file.thumbnail_url}
							alt=""
							class="size-16 shrink-0 rounded-md border object-cover"
						/>
					{/if}
					<Dialog.Title class="min-w-0 flex-1 text-lg font-semibold break-words">
						{file.name}
					</Dialog.Title>
					<Dialog.Close
						class="-mt-1 -mr-2 flex size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
						aria-label={m['files.close']({})}
					>
						<X class="size-4" />
					</Dialog.Close>
				</div>

				<dl class="mt-5 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
					<dt class="text-muted-foreground">{m['files.type']({})}</dt>
					<dd class="min-w-0 break-words">{file.content_type}</dd>
					<dt class="text-muted-foreground">{m['files.size']({})}</dt>
					<dd>{formatBytes(file.size)}</dd>
					<dt class="text-muted-foreground">{m['files.modified']({})}</dt>
					<dd>
						{new Date(file.created_at).toLocaleString(getLocale(), {
							dateStyle: 'medium',
							timeStyle: 'short'
						})}
					</dd>
					<dt class="text-muted-foreground">{m['files.location']({})}</dt>
					<dd class="min-w-0 break-words">
						<a class="hover:underline" href={folderHref(null)}>{m['files.my_files']({})}</a>
						{#each path as folder (folder.id)}
							<span class="text-muted-foreground"> / </span>
							<a class="hover:underline" href={folderHref(folder.id)}>{folder.name}</a>
						{/each}
					</dd>
				</dl>

				{#if error}<p class="mt-3 text-sm text-destructive">{error}</p>{/if}

				<div class="mt-6 grid grid-cols-5 gap-1 border-t pt-4">
					<button
						class="{action} {file.share_token ? 'text-primary' : ''}"
						onclick={() =>
							file &&
							(sharing = {
								kind: 'file',
								id: file.id,
								name: file.name,
								token: file.share_token
							})}
					>
						<Share2 class="size-5" />
						{m['files.share']({})}
					</button>
					<button class={action} onclick={() => (renaming = file)}>
						<Pencil class="size-5" />
						{m['files.rename']({})}
					</button>
					<button class={action} onclick={download}>
						<Download class="size-5" />
						{m['files.download']({})}
					</button>
					<button class={action} onclick={() => (moving = true)}>
						<FolderInput class="size-5" />
						{m['files.move_short']({})}
					</button>
					<button class="{action} text-destructive" onclick={() => (deleting = file)}>
						<Trash2 class="size-5" />
						{m['files.delete']({})}
					</button>
				</div>
			{/if}
		</Dialog.Content>
	</Dialog.Portal>
</Dialog.Root>

<RenameFileDialog bind:file={renaming} onRenamed={changed} />
<ShareDialog
	bind:target={sharing}
	onChanged={(_, token) => file && changed({ ...file, share_token: token })}
/>
<DeleteFileDialog bind:file={deleting} onDeleted={deleted} />
<MoveDialog
	bind:open={moving}
	from={folderId}
	movingFolderIds={[]}
	count={1}
	description={file?.name ?? ''}
	onMove={move}
/>
