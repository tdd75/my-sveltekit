<!-- A shared folder, open to anyone with the link. -->
<script lang="ts">
	import { page } from '$app/state';
	import PageTitle from '#lib/components/app/page-title.svelte';
	import { folderService, type SharedFolder, type StoredFile } from '#lib/services/file.js';
	import { formatBytes } from '#lib/utils.js';
	import * as m from '#lib/paraglide/messages.js';
	import {
		ChevronRight,
		Download,
		File,
		FileText,
		Folder,
		Image,
		LoaderCircle,
		Music,
		Video
	} from '@lucide/svelte';

	const token = $derived(page.params.token ?? '');
	const folderId = $derived(
		page.url.searchParams.has('folder') ? Number(page.url.searchParams.get('folder')) : null
	);

	let shared = $state<SharedFolder | null>(null);
	let loading = $state(true);
	let failed = $state(false);

	$effect(() => {
		const current = { token, folderId };
		loading = true;
		failed = false;
		folderService
			.shared(current.token, current.folderId)
			.then((found) => (shared = found))
			.catch(() => (failed = true))
			.finally(() => (loading = false));
	});

	const href = (id: number | null) => (id === null ? `/s/${token}` : `/s/${token}?folder=${id}`);

	function iconOf(file: StoredFile) {
		const type = file.content_type;
		if (type.startsWith('image/')) return Image;
		if (type.startsWith('video/')) return Video;
		if (type.startsWith('audio/')) return Music;
		if (type.startsWith('text/') || type === 'application/pdf') return FileText;
		return File;
	}

	// Pictures, video, audio and PDFs open in the browser; everything else downloads.
	const viewable = (file: StoredFile) =>
		/^(image|video|audio)\//.test(file.content_type) || file.content_type === 'application/pdf';
</script>

<PageTitle parts={[shared?.name ?? m['share.title']({})]} />

<div class="app-container min-h-[calc(100vh-8rem)] pt-6 pb-24 sm:py-12">
	{#if failed}
		<p class="py-20 text-center text-muted-foreground">{m['share.not_found']({})}</p>
	{:else if loading && !shared}
		<div class="flex justify-center py-20 text-muted-foreground">
			<LoaderCircle class="size-6 animate-spin" aria-label={m['media.loading']({})} />
		</div>
	{:else if shared}
		<p class="text-sm text-muted-foreground">{m['share.title']({})}</p>
		<nav class="mt-1 mb-6 flex flex-wrap items-center gap-1 text-2xl font-bold sm:text-3xl">
			{#each shared.path as folder, index (folder.id)}
				{#if index > 0}<ChevronRight class="size-5 text-muted-foreground" />{/if}
				{#if index < shared.path.length - 1}
					<a
						href={href(index === 0 ? null : folder.id)}
						class="text-muted-foreground hover:underline"
					>
						{folder.name}
					</a>
				{:else}
					<h1>{folder.name}</h1>
				{/if}
			{/each}
		</nav>

		{#if shared.folders.length === 0 && shared.files.length === 0}
			<p class="rounded-xl border border-dashed py-16 text-center text-muted-foreground">
				{m['share.empty']({})}
			</p>
		{:else}
			<ul class="divide-y rounded-xl border">
				{#each shared.folders as folder (folder.id)}
					<li>
						<a
							href={href(folder.id)}
							class="flex items-center gap-3 px-3 py-2.5 transition-colors hover:bg-accent/60 sm:px-4"
						>
							<span
								class="flex size-10 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground"
							>
								<Folder class="size-5" />
							</span>
							<span class="min-w-0 flex-1 truncate font-medium">{folder.name}</span>
							<ChevronRight class="size-4 text-muted-foreground" />
						</a>
					</li>
				{/each}
				{#each shared.files as file (file.id)}
					{@const Icon = iconOf(file)}
					<li class="flex items-center gap-1 pr-2">
						<a
							href={viewable(file)
								? file.preview_url
								: folderService.apiUrl(file.download_url ?? '')}
							target={viewable(file) ? '_blank' : undefined}
							rel="noopener"
							class="flex min-w-0 flex-1 items-center gap-3 py-2.5 pl-3 sm:pl-4"
						>
							<span
								class="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-md bg-muted text-muted-foreground"
							>
								{#if file.thumbnail_url}
									<img
										src={file.thumbnail_url}
										alt=""
										loading="lazy"
										class="size-full object-cover"
									/>
								{:else}
									<Icon class="size-5" />
								{/if}
							</span>
							<span class="min-w-0 flex-1">
								<span class="block truncate text-sm font-medium hover:underline">{file.name}</span>
								<span class="block text-xs text-muted-foreground">{formatBytes(file.size)}</span>
							</span>
						</a>
						<a
							href={folderService.apiUrl(file.download_url ?? '')}
							class="flex size-9 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
							aria-label={m['share.download']({})}
							title={m['share.download']({})}
						>
							<Download class="size-4" />
						</a>
					</li>
				{/each}
			</ul>
		{/if}
	{/if}
</div>
