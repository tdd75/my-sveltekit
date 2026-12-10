<script lang="ts">
	import { Dialog } from 'bits-ui';
	import { Check, ListMusic, LoaderCircle, Plus, X } from '@lucide/svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import { playlistService, type Playlist } from '#lib/services/playlist.js';
	import * as m from '#lib/paraglide/messages.js';
	import { GROUPS, type GroupKind } from '#lib/media-groups.js';

	let {
		open = $bindable(false),
		fileIds,
		kind = 'custom'
	}: {
		open?: boolean;
		fileIds: number[];
		/** Music playlists by default; albums or collections for photos and videos. */
		kind?: 'custom' | GroupKind;
	} = $props();

	const group = $derived(kind === 'custom' ? null : GROUPS[kind]);

	let playlists = $state<Playlist[]>([]);
	let loading = $state(false);
	let busy = $state<number | 'new' | null>(null);
	let added = $state<number | null>(null);
	let error = $state('');
	let name = $state('');

	$effect(() => {
		if (!open) return;
		error = '';
		name = '';
		added = null;
		loading = true;
		playlistService
			.list(kind === 'custom' ? undefined : kind)
			.then((list) => (playlists = list.filter((playlist) => playlist.kind === kind)))
			.catch((err) => (error = err.message))
			.finally(() => (loading = false));
	});

	async function addTo(playlist: Playlist) {
		busy = playlist.id;
		error = '';
		try {
			await playlistService.addTracks(playlist.id, fileIds);
			added = playlist.id;
			setTimeout(() => (open = false), 500);
		} catch (err) {
			error = err instanceof Error ? err.message : String(err);
		} finally {
			busy = null;
		}
	}

	async function createAndAdd(event: SubmitEvent) {
		event.preventDefault();
		busy = 'new';
		error = '';
		try {
			const playlist = await playlistService.create(name, kind);
			playlists = [...playlists, playlist];
			name = '';
			await addTo(playlist);
		} catch (err) {
			error = err instanceof Error ? err.message : String(err);
			busy = null;
		}
	}
</script>

<Dialog.Root bind:open>
	<Dialog.Portal>
		<Dialog.Overlay class="fixed inset-0 z-[60] bg-black/50" />
		<Dialog.Content
			class="fixed top-1/2 left-1/2 z-[60] flex max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] max-w-sm -translate-x-1/2 -translate-y-1/2 flex-col rounded-lg border bg-background shadow-xl outline-none"
			onOpenAutoFocus={(event) => event.preventDefault()}
		>
			<div class="flex items-center justify-between gap-4 border-b p-4">
				<Dialog.Title class="text-lg font-semibold">
					{group ? group.addTo() : m['media.add_to_playlist']({})}
				</Dialog.Title>
				<Dialog.Close
					class="flex size-8 shrink-0 items-center justify-center rounded-md hover:bg-accent"
					aria-label={m['media.close']({})}
				>
					<X class="size-4" />
				</Dialog.Close>
			</div>
			<form class="flex gap-2 border-b p-4" onsubmit={createAndAdd}>
				<input
					bind:value={name}
					class="h-9 min-w-0 flex-1 rounded-md border bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
					placeholder={group ? group.newGroup() : m['media.new_playlist']({})}
					aria-label={m['media.playlist_name']({})}
					maxlength="100"
				/>
				<Button type="submit" size="sm" class="h-9" disabled={!name.trim() || busy !== null}>
					{#if busy === 'new'}
						<LoaderCircle class="size-4 animate-spin" />
					{:else}
						<Plus class="size-4" />
					{/if}
					{m['media.create']({})}
				</Button>
			</form>
			<ul class="min-h-32 flex-1 overflow-y-auto p-2" aria-busy={loading}>
				{#if error}
					<li class="p-3 text-sm text-destructive">{error}</li>
				{/if}
				{#if loading}
					<li class="flex justify-center p-6 text-muted-foreground">
						<LoaderCircle class="size-5 animate-spin" />
					</li>
				{:else if playlists.length === 0}
					<li class="p-6 text-center text-sm text-muted-foreground">
						{group ? group.noGroups() : m['media.no_playlists']({})}
					</li>
				{/if}
				{#each playlists as playlist (playlist.id)}
					<li>
						<button
							class="flex w-full items-center gap-3 rounded-md px-3 py-2 text-left text-sm hover:bg-accent disabled:pointer-events-none disabled:opacity-60"
							disabled={busy !== null || added !== null}
							onclick={() => addTo(playlist)}
						>
							<ListMusic class="size-5 shrink-0 text-muted-foreground" />
							<span class="min-w-0 flex-1 truncate">{playlist.name}</span>
							{#if busy === playlist.id}
								<LoaderCircle class="size-4 animate-spin" />
							{:else if added === playlist.id}
								<Check class="size-4 text-primary" />
							{:else}
								<span class="text-xs text-muted-foreground">
									{group
										? group.count(playlist.track_count)
										: m['media.tracks']({ count: playlist.track_count })}
								</span>
							{/if}
						</button>
					</li>
				{/each}
			</ul>
		</Dialog.Content>
	</Dialog.Portal>
</Dialog.Root>
