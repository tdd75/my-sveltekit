<script lang="ts">
	import { untrack } from 'svelte';
	import { Dialog } from 'bits-ui';
	import { ChevronRight, Folder as FolderIcon, X } from '@lucide/svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import { driveService, type DriveItem } from '#lib/services/drive.js';
	import * as m from '#lib/paraglide/messages.js';

	interface Props {
		open: boolean;
		title: string;
		description: string;
		onPick: (folder: { id: string | null; name: string }) => void;
	}

	let { open = $bindable(), title, description, onPick }: Props = $props();

	let trail = $state<DriveItem[]>([]);
	let folders = $state<DriveItem[]>([]);
	let loading = $state(false);
	let error = $state('');
	let loadId = 0;

	const rootName = m['drive.my_drive']({});
	const here = $derived(trail.at(-1) ?? null);

	async function browse(folder: DriveItem | null) {
		const current = ++loadId;
		loading = true;
		error = '';
		try {
			const items = await driveService.items(folder?.id ?? null);
			if (current !== loadId) return;
			folders = items.filter((item) => item.is_folder);
			if (!folder) trail = [];
			else {
				const index = trail.findIndex((item) => item.id === folder.id);
				trail = index === -1 ? [...trail, folder] : trail.slice(0, index + 1);
			}
		} catch (err) {
			if (current === loadId) error = err instanceof Error ? err.message : String(err);
		} finally {
			if (current === loadId) loading = false;
		}
	}

	$effect(() => {
		if (open) untrack(() => browse(here));
	});

	function confirm() {
		open = false;
		onPick({ id: here?.id ?? null, name: here?.name ?? rootName });
	}
</script>

<Dialog.Root bind:open>
	<Dialog.Portal>
		<Dialog.Overlay class="fixed inset-0 z-50 bg-black/50" />
		<Dialog.Content
			class="fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 flex-col rounded-lg border bg-background shadow-xl outline-none"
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
				{#each trail as crumb (crumb.id)}
					<ChevronRight class="size-4 shrink-0 text-muted-foreground" />
					<button
						type="button"
						class="max-w-40 truncate rounded px-1.5 py-0.5 hover:bg-accent"
						onclick={() => browse(crumb)}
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
						{m['drive.no_subfolders']({})}
					</li>
				{/if}
				{#each folders as folder (folder.id)}
					<li>
						<button
							type="button"
							class="flex w-full items-center gap-3 rounded-md px-3 py-2 text-left text-sm hover:bg-accent"
							onclick={() => browse(folder)}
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
				<Button disabled={loading} onclick={confirm}>{m['drive.pick_here']({})}</Button>
			</div>
		</Dialog.Content>
	</Dialog.Portal>
</Dialog.Root>
