<script lang="ts">
	// Only actions the player does not already show as buttons (like, add to playlist).
	import { DropdownMenu } from 'bits-ui';
	import { Ellipsis, ImagePlus, Trash2 } from '@lucide/svelte';
	import DeleteFileDialog from '../delete-file-dialog.svelte';
	import CoverDialog from './cover-dialog.svelte';
	import type { StoredFile } from '#lib/services/file.js';
	import * as m from '#lib/paraglide/messages.js';

	interface Props {
		file: StoredFile;
		class?: string;
		onDeleted?: () => void;
	}

	let { file, class: className = 'size-9', onDeleted }: Props = $props();

	let choosingCover = $state(false);
	let deleting = $state<StoredFile | null>(null);

	const item =
		'flex items-center gap-2.5 rounded-sm px-2 py-1.5 text-sm outline-none select-none data-highlighted:bg-accent data-highlighted:text-accent-foreground';
</script>

<DropdownMenu.Root>
	<DropdownMenu.Trigger
		class="flex shrink-0 items-center justify-center rounded-full hover:bg-accent data-[state=open]:bg-accent {className}"
		aria-label={m['media.more_actions']({})}
		title={m['media.more_actions']({})}
	>
		<Ellipsis class="size-5" />
	</DropdownMenu.Trigger>
	<DropdownMenu.Content
		class="z-50 min-w-48 rounded-md border bg-popover p-1 text-popover-foreground shadow-md outline-none"
		sideOffset={4}
		align="end"
	>
		<DropdownMenu.Item class={item} onSelect={() => (choosingCover = true)}>
			<ImagePlus class="size-4" />
			{m['media.change_cover']({})}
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

<CoverDialog bind:open={choosingCover} {file} />
<DeleteFileDialog bind:file={deleting} onDeleted={() => onDeleted?.()} />
