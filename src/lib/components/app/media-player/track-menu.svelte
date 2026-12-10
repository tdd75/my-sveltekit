<script lang="ts">
	// Only actions the player does not already show as buttons (like, add to playlist).
	import { DropdownMenu } from 'bits-ui';
	import { ImagePlus } from '@lucide/svelte';
	import FileMenu from '../file-menu.svelte';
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
</script>

<FileMenu
	{file}
	class="{className} hover:bg-accent data-[state=open]:bg-accent"
	iconClass="size-5"
	onDeleted={() => onDeleted?.()}
>
	{#snippet items(item)}
		<DropdownMenu.Item class={item} onSelect={() => (choosingCover = true)}>
			<ImagePlus class="size-4" />
			{m['media.change_cover']({})}
		</DropdownMenu.Item>
	{/snippet}
</FileMenu>

<CoverDialog bind:open={choosingCover} {file} />
