<script lang="ts">
	// The "more" menu of a file in the media pages: its own actions first, then the ones every file has.
	import type { Snippet } from 'svelte';
	import { DropdownMenu } from 'bits-ui';
	import { Download, Ellipsis, Info, Share2, Trash2 } from '@lucide/svelte';
	import ShareDialog, { type ShareTarget } from './share-dialog.svelte';
	import DeleteFileDialog from './delete-file-dialog.svelte';
	import FileInfoDialog from './file-info-dialog.svelte';
	import { fileService, type StoredFile } from '#lib/services/file.js';
	import { player } from '#lib/stores/player.svelte.js';
	import * as m from '#lib/paraglide/messages.js';

	interface Props {
		file: StoredFile;
		/** Classes of the trigger button. */
		class?: string;
		iconClass?: string;
		/** Items shown above the common ones; receives the class an item should use. */
		items?: Snippet<[string]>;
		/** Called after the file was renamed or moved from its info dialog. */
		onChanged?: (file: StoredFile) => void;
		onDeleted?: (file: StoredFile) => void;
		/** Shows Share as its own button next to the menu, as viewers do. */
		shareButton?: boolean;
	}

	let {
		file,
		class:
			className = 'size-9 text-muted-foreground hover:bg-accent hover:text-foreground data-[state=open]:bg-accent',
		iconClass = 'size-4',
		items,
		onChanged,
		onDeleted,
		shareButton = false
	}: Props = $props();

	let showing = $state<StoredFile | null>(null);
	let deleting = $state<StoredFile | null>(null);
	let sharing = $state<ShareTarget | null>(null);

	const item =
		'flex items-center gap-2.5 rounded-sm px-2 py-1.5 text-sm outline-none select-none data-highlighted:bg-accent data-highlighted:text-accent-foreground';

	function share() {
		sharing = { kind: 'file', id: file.id, name: file.name, token: file.share_token };
	}

	async function download() {
		try {
			window.location.href = await fileService.downloadUrl(file.id);
		} catch {
			// the file is gone or the session ended; the page shows that on its next load
		}
	}

	function changed(updated: StoredFile) {
		player.fileChanged(updated);
		onChanged?.(updated);
	}
</script>

{#if shareButton}
	<button
		class="flex shrink-0 items-center justify-center rounded-full transition-colors {className}"
		aria-label={m['files.share']({})}
		title={m['files.share']({})}
		onclick={share}
	>
		<Share2 class={iconClass} />
	</button>
{/if}
<DropdownMenu.Root>
	<DropdownMenu.Trigger
		class="flex shrink-0 items-center justify-center rounded-full transition-colors {className}"
		aria-label={m['media.more_actions']({})}
		title={m['media.more_actions']({})}
	>
		<Ellipsis class={iconClass} />
	</DropdownMenu.Trigger>
	<DropdownMenu.Content
		class="z-[60] min-w-48 rounded-md border bg-popover p-1 text-popover-foreground shadow-md outline-none"
		sideOffset={4}
		align="end"
	>
		{#if items}
			{@render items(item)}
			<DropdownMenu.Separator class="-mx-1 my-1 h-px bg-border" />
		{/if}
		<DropdownMenu.Item class={item} onSelect={() => (showing = file)}>
			<Info class="size-4" />
			{m['files.info']({})}
		</DropdownMenu.Item>
		{#if !shareButton}
			<DropdownMenu.Item class={item} onSelect={share}>
				<Share2 class="size-4" />
				{m['files.share']({})}
			</DropdownMenu.Item>
		{/if}
		<DropdownMenu.Item class={item} onSelect={download}>
			<Download class="size-4" />
			{m['files.download']({})}
		</DropdownMenu.Item>
		<DropdownMenu.Item
			class="{item} text-destructive data-highlighted:text-destructive"
			onSelect={() => (deleting = file)}
		>
			<Trash2 class="size-4" />
			{m['files.delete']({})}
		</DropdownMenu.Item>
	</DropdownMenu.Content>
</DropdownMenu.Root>

<FileInfoDialog bind:file={showing} />
<ShareDialog
	bind:target={sharing}
	onChanged={(_, token) => changed({ ...file, share_token: token })}
/>
<DeleteFileDialog bind:file={deleting} onDeleted={(file) => onDeleted?.(file)} />
