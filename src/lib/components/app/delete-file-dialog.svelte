<script lang="ts">
	import { Dialog } from 'bits-ui';
	import { LoaderCircle } from '@lucide/svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import { fileService, type StoredFile } from '#lib/services/file.js';
	import { likes } from '#lib/stores/likes.svelte.js';
	import { player } from '#lib/stores/player.svelte.js';
	import * as m from '#lib/paraglide/messages.js';

	interface Props {
		/** File waiting for confirmation; null when closed. */
		file: StoredFile | null;
		onDeleted: (file: StoredFile) => void;
	}

	let { file = $bindable(), onDeleted }: Props = $props();

	let deleting = $state(false);
	let error = $state('');
	let confirmButton = $state<HTMLButtonElement | null>(null);

	$effect(() => {
		if (file) error = '';
	});

	async function remove() {
		if (!file) return;
		const target = file;
		deleting = true;
		error = '';
		try {
			await fileService.remove(target.id);
			player.forget(target.id);
			likes.forget(target.id);
			onDeleted(target);
			file = null;
		} catch (err) {
			error = err instanceof Error ? err.message : String(err);
		} finally {
			deleting = false;
		}
	}
</script>

<Dialog.Root
	open={file !== null}
	onOpenChange={(open) => {
		if (!open && !deleting) file = null;
	}}
>
	<Dialog.Portal>
		<Dialog.Overlay class="fixed inset-0 z-[60] bg-black/50" />
		<Dialog.Content
			class="fixed top-1/2 left-1/2 z-[60] w-[calc(100vw-2rem)] max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-lg border bg-background p-6 shadow-xl outline-none"
			onOpenAutoFocus={(event) => {
				event.preventDefault();
				confirmButton?.focus();
			}}
		>
			<Dialog.Title class="text-lg font-semibold break-words">
				{m['files.delete_title']({ name: file?.name ?? '' })}
			</Dialog.Title>
			<Dialog.Description class="mt-2 text-sm text-muted-foreground">
				{m['files.delete_description']({})}
			</Dialog.Description>
			{#if error}<p class="mt-2 text-sm text-destructive">{error}</p>{/if}
			<div class="mt-6 flex justify-end gap-2">
				<Button variant="ghost" disabled={deleting} onclick={() => (file = null)}>
					{m['files.cancel']({})}
				</Button>
				<Button variant="destructive" bind:ref={confirmButton} disabled={deleting} onclick={remove}>
					{#if deleting}
						<LoaderCircle class="size-4 animate-spin" />
						{m['files.deleting']({})}
					{:else}
						{m['files.delete']({})}
					{/if}
				</Button>
			</div>
		</Dialog.Content>
	</Dialog.Portal>
</Dialog.Root>
