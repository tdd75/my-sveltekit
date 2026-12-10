<script lang="ts">
	import { goto } from '$app/navigation';
	import MusicTabs from '#lib/components/app/music-tabs.svelte';
	import PageTitle from '#lib/components/app/page-title.svelte';
	import PlaylistNameDialog from '#lib/components/app/playlist-name-dialog.svelte';
	import SidePlayer from '#lib/components/app/media-player/side-player.svelte';
	import { playlistService, type Playlist } from '#lib/services/playlist.js';
	import * as m from '#lib/paraglide/messages.js';
	import { Heart, ListMusic, LoaderCircle, Plus } from '@lucide/svelte';

	let playlists = $state<Playlist[]>([]);
	let loading = $state(true);
	let error = $state('');
	let creating = $state(false);

	$effect(() => {
		playlistService
			.list()
			.then((list) => (playlists = list))
			.catch((err) => (error = err.message))
			.finally(() => (loading = false));
	});

	async function create(name: string) {
		const playlist = await playlistService.create(name);
		await goto(`/user/music/playlists/${playlist.id}`);
	}
</script>

<PageTitle parts={[m['media.playlists']({}), m['media.music']({})]} />

<div class="app-container flex min-h-[calc(100vh-8rem)] items-start gap-8">
	<div class="min-w-0 flex-1 pt-6 pb-24 sm:py-12">
		<div class="mb-6">
			<h1 class="text-2xl font-bold sm:text-3xl">{m['media.music']({})}</h1>
			<p class="mt-2 hidden text-muted-foreground sm:block">{m['media.music_description']({})}</p>
		</div>
		<MusicTabs />

		{#if loading}
			<div class="flex justify-center py-20 text-muted-foreground">
				<LoaderCircle class="size-6 animate-spin" aria-label={m['media.loading']({})} />
			</div>
		{:else if error}
			<p class="py-10 text-center text-destructive">{error}</p>
		{:else}
			<div class="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
				<button
					class="flex aspect-square flex-col items-center justify-center gap-2 rounded-xl border border-dashed text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
					onclick={() => (creating = true)}
				>
					<Plus class="size-8" />
					<span class="text-sm font-medium">{m['media.new_playlist']({})}</span>
				</button>
				{#each playlists as playlist (playlist.id)}
					{@const liked = playlist.kind === 'liked'}
					<a href="/user/music/playlists/{playlist.id}" class="group flex flex-col gap-2">
						<span
							class="flex aspect-square items-center justify-center rounded-xl transition-transform group-hover:scale-[1.02] {liked
								? 'bg-linear-to-br from-rose-500 to-violet-600 text-white'
								: 'bg-muted text-muted-foreground'}"
						>
							{#if liked}
								<Heart class="size-12 fill-current" />
							{:else}
								<ListMusic class="size-12" />
							{/if}
						</span>
						<span class="min-w-0 px-0.5">
							<span class="block truncate text-sm font-medium">{playlist.name}</span>
							<span class="block text-xs text-muted-foreground">
								{playlist.track_count === 1
									? m['media.track_one']({})
									: m['media.tracks']({ count: playlist.track_count })}
							</span>
						</span>
					</a>
				{/each}
			</div>
			{#if playlists.length <= 1}
				<p class="mt-6 text-sm text-muted-foreground">{m['media.no_playlists']({})}</p>
			{/if}
		{/if}
	</div>
	<SidePlayer />
</div>

<PlaylistNameDialog
	bind:open={creating}
	title={m['media.new_playlist']({})}
	submitLabel={m['media.create']({})}
	onSubmit={create}
/>
