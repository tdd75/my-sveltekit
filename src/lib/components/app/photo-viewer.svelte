<script lang="ts">
	import { Dialog } from 'bits-ui';
	import { ChevronLeft, ChevronRight, Trash2, X } from '@lucide/svelte';
	import type { PagedFiles } from '#lib/paged-files.svelte.js';
	import type { StoredFile } from '#lib/services/file.js';
	import * as m from '#lib/paraglide/messages.js';

	interface Props {
		photos: PagedFiles;
		/** Photo being shown; null when closed. */
		index: number | null;
		onDelete: (file: StoredFile) => void;
	}

	let { photos, index = $bindable(), onDelete }: Props = $props();

	const photo = $derived(index === null ? null : (photos.items[index] ?? null));
	const hasPrevious = $derived(index !== null && index > 0);
	const hasNext = $derived(index !== null && (index < photos.items.length - 1 || photos.hasMore));

	// Fetch the next page before the last loaded photo, so stepping forward never stalls.
	$effect(() => {
		if (index !== null && index >= photos.items.length - 3) photos.loadMore();
	});

	function step(offset: number) {
		if (index === null) return;
		const next = index + offset;
		if (next >= 0 && next < photos.items.length) index = next;
	}

	function onKeydown(event: KeyboardEvent) {
		if (event.key === 'ArrowLeft') step(-1);
		else if (event.key === 'ArrowRight') step(1);
	}
</script>

<Dialog.Root bind:open={() => index !== null, (value) => !value && (index = null)}>
	<Dialog.Portal>
		<Dialog.Overlay class="fixed inset-0 z-50 bg-black/90" />
		<Dialog.Content
			class="fixed inset-0 z-50 flex flex-col text-white outline-none"
			onkeydown={onKeydown}
		>
			<div class="flex items-center gap-4 p-3">
				<Dialog.Title class="min-w-0 flex-1 truncate text-sm">{photo?.name}</Dialog.Title>
				{#if photo}
					<button
						class="flex size-9 items-center justify-center rounded-full hover:bg-white/10"
						aria-label={m['files.delete']({})}
						title={m['files.delete']({})}
						onclick={() => photo && onDelete(photo)}
					>
						<Trash2 class="size-5" />
					</button>
				{/if}
				<Dialog.Close
					class="flex size-9 items-center justify-center rounded-full hover:bg-white/10"
					aria-label={m['media.close']({})}
				>
					<X class="size-5" />
				</Dialog.Close>
			</div>
			<div class="relative flex min-h-0 flex-1 items-center justify-center px-2 pb-4 sm:px-16">
				{#if photo}
					{#key photo.id}
						<img
							src={photo.preview_url}
							alt={photo.name}
							class="max-h-full max-w-full object-contain"
						/>
					{/key}
				{/if}
				{#if hasPrevious}
					<button
						class="absolute left-2 flex size-10 items-center justify-center rounded-full bg-black/40 hover:bg-black/60"
						aria-label={m['media.previous_photo']({})}
						onclick={() => step(-1)}
					>
						<ChevronLeft class="size-6" />
					</button>
				{/if}
				{#if hasNext}
					<button
						class="absolute right-2 flex size-10 items-center justify-center rounded-full bg-black/40 hover:bg-black/60"
						aria-label={m['media.next_photo']({})}
						onclick={() => step(1)}
					>
						<ChevronRight class="size-6" />
					</button>
				{/if}
			</div>
		</Dialog.Content>
	</Dialog.Portal>
</Dialog.Root>
