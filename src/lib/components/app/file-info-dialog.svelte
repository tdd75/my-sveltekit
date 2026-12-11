<script lang="ts">
	// A file's details, opened from the media pages and the files page.
	import { Dialog } from 'bits-ui';
	import { X } from '@lucide/svelte';
	import { folderService, type StoredFile } from '#lib/services/file.js';
	import { formatBytes } from '#lib/utils.js';
	import * as m from '#lib/paraglide/messages.js';
	import { getLocale } from '#lib/paraglide/runtime.js';

	interface Props {
		/** File being shown; null when closed. */
		file: StoredFile | null;
	}

	let { file = $bindable() }: Props = $props();

	let path = $state<{ id: number; name: string }[]>([]);

	const folderId = $derived(file?.folder_id ?? null);

	$effect(() => {
		const id = folderId;
		const open = file !== null;
		path = [];
		if (!open || id === null) return;
		let current = true;
		folderService
			.get(id)
			.then((folder) => current && (path = folder.path ?? [folder]))
			.catch(() => {});
		return () => (current = false);
	});

	const folderHref = (id: number | null) =>
		id === null ? '/user/files' : `/user/files?folder=${id}`;
	// The files page scrolls to the file and flashes it.
	const fileHref = (target: StoredFile) =>
		`${folderHref(target.folder_id ?? null)}${target.folder_id ? '&' : '?'}highlight=${target.id}`;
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
						<a class="hover:underline" href={folderHref(null)} onclick={() => (file = null)}>
							{m['files.my_files']({})}
						</a>
						{#each path as folder (folder.id)}
							<span class="text-muted-foreground"> / </span>
							<a class="hover:underline" href={folderHref(folder.id)} onclick={() => (file = null)}>
								{folder.name}
							</a>
						{/each}
						<span class="text-muted-foreground"> / </span>
						<a
							class="font-medium text-primary hover:underline"
							href={fileHref(file)}
							onclick={() => (file = null)}
						>
							{file.name}
						</a>
					</dd>
				</dl>
			{/if}
		</Dialog.Content>
	</Dialog.Portal>
</Dialog.Root>
