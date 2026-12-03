<script lang="ts">
	import { onDestroy, onMount } from 'svelte';
	import { SvelteSet } from 'svelte/reactivity';
	import { formatBytes } from '#lib/utils.js';
	import { canStoreFiles } from '#lib/services/auth.js';
	import { useUserProfile } from '#lib/hooks/use-user-profile.svelte.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Card, CardContent } from '#lib/components/ui/card/index.js';
	import {
		fileService,
		type FileOrder,
		type StoredFile,
		type TaskProgress
	} from '#lib/services/file.js';
	import * as m from '#lib/paraglide/messages.js';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import {
		ArrowUpDown,
		ChevronLeft,
		ChevronRight,
		Download,
		File as FileIcon,
		BookOpen,
		FileAudio,
		FileText,
		FileVideo,
		LayoutGrid,
		Link2,
		Link2Off,
		List,
		Trash2,
		MailWarning,
		Upload,
		X
	} from '@lucide/svelte';

	type View = 'grid' | 'list';
	interface PendingUpload {
		key: string;
		name: string;
		size: number;
		percent: number;
		error?: string;
	}

	const pageSizes = [12, 24, 48, 96];

	let files = $state<StoredFile[]>([]);
	let count = $state(0);
	let page = $state(1);
	let pageSize = $state(24);
	let loading = $state(true);
	const me = useUserProfile();
	// Unknown until the profile loads, so the button is not flashed as disabled.
	const locked = $derived(!!me.data && !canStoreFiles(me.data));
	let usedBytes = $state(0);
	let quotaBytes = $state<number | null>(null);
	let pending = $state<PendingUpload[]>([]);
	const selected = new SvelteSet<number>();
	let view = $state<View>('grid');
	let order = $state<FileOrder>('-created_at');
	let notice = $state('');
	let noticeTimer: ReturnType<typeof setTimeout> | undefined;
	const orders: [FileOrder, () => string][] = [
		['-created_at', () => m['files.sort_newest']({})],
		['created_at', () => m['files.sort_oldest']({})],
		['name', () => m['files.sort_name_asc']({})],
		['-name', () => m['files.sort_name_desc']({})],
		['-size', () => m['files.sort_largest']({})],
		['size', () => m['files.sort_smallest']({})]
	];
	let error = $state('');
	let zipProgress = $state<TaskProgress | null>(null);
	let previewing = $state<StoredFile | null>(null);
	let previewText = $state<string | null>(null);
	let stopWatching: (() => void) | undefined;
	let input: HTMLInputElement;

	const selectedFiles = $derived(files.filter((file) => selected.has(file.id)));
	const selecting = $derived(selected.size > 0);
	const totalPages = $derived(Math.max(1, Math.ceil(count / pageSize)));

	function message(err: unknown) {
		return err instanceof Error ? err.message : String(err);
	}

	let loadId = 0;

	async function load() {
		const id = ++loadId;
		loading = true;
		try {
			const list = await fileService.list(page, pageSize, order);
			if (id !== loadId) return;
			// The last page emptied out after deletes; step back.
			if (list.items.length === 0 && page > 1) {
				page = Math.max(1, Math.ceil(list.count / pageSize));
				return load();
			}
			files = list.items;
			count = list.count;
			usedBytes = list.used_bytes;
			quotaBytes = list.quota_bytes;
		} catch (err) {
			error = message(err);
		} finally {
			if (id === loadId) loading = false;
		}
	}

	function goTo(next: number) {
		page = Math.min(Math.max(1, next), totalPages);
		selected.clear();
		load();
	}

	function setPageSize(next: number) {
		pageSize = next;
		remember('files.page_size', String(next));
		goTo(1);
	}

	function remember(key: string, value: string) {
		try {
			localStorage.setItem(key, value);
		} catch {
			// storage unavailable
		}
	}

	function setView(next: View) {
		view = next;
		remember('files.view', next);
	}

	function setOrder(next: FileOrder) {
		order = next;
		remember('files.order', next);
		goTo(1);
	}

	function showNotice(text: string) {
		notice = text;
		clearTimeout(noticeTimer);
		noticeTimer = setTimeout(() => (notice = ''), 3000);
	}

	function patchFile(id: number, patch: Partial<StoredFile>) {
		files = files.map((file) => (file.id === id ? { ...file, ...patch } : file));
		if (previewing?.id === id) previewing = { ...previewing, ...patch };
	}

	async function copyLink(file: StoredFile) {
		error = '';
		try {
			// Safari only allows clipboard writes started by the click itself, so hand it a promise.
			const token = fileService.share(file.id);
			const blob = token.then(
				(value) => new Blob([fileService.shareUrl(value)], { type: 'text/plain' })
			);
			await navigator.clipboard.write([new ClipboardItem({ 'text/plain': blob })]);
			patchFile(file.id, { share_token: await token });
			showNotice(m['files.link_copied']({}));
		} catch (err) {
			error = message(err);
		}
	}

	async function stopSharing(file: StoredFile) {
		error = '';
		try {
			await fileService.unshare(file.id);
			patchFile(file.id, { share_token: undefined });
			showNotice(m['files.sharing_stopped']({}));
		} catch (err) {
			error = message(err);
		}
	}

	function handleUpload(event: Event) {
		const chosen = Array.from((event.currentTarget as HTMLInputElement).files ?? []);
		input.value = '';
		error = '';
		for (const file of chosen) uploadOne(file);
	}

	let dragDepth = $state(0);

	function hasFiles(event: DragEvent) {
		return !locked && (event.dataTransfer?.types.includes('Files') ?? false);
	}

	function onDragEnter(event: DragEvent) {
		if (!hasFiles(event)) return;
		event.preventDefault();
		dragDepth += 1;
	}

	function onDragOver(event: DragEvent) {
		if (!hasFiles(event)) return;
		event.preventDefault();
		event.dataTransfer!.dropEffect = 'copy';
	}

	function onDragLeave(event: DragEvent) {
		if (hasFiles(event)) dragDepth = Math.max(0, dragDepth - 1);
	}

	function onDrop(event: DragEvent) {
		if (!hasFiles(event)) return;
		event.preventDefault();
		dragDepth = 0;
		error = '';
		const items = Array.from(event.dataTransfer?.items ?? []);
		// Folders show up as files too; skip them.
		const dropped = items
			.filter((item) => item.kind === 'file' && !item.webkitGetAsEntry?.()?.isDirectory)
			.map((item) => item.getAsFile())
			.filter((file): file is File => file !== null);
		for (const file of dropped) uploadOne(file);
	}

	async function uploadOne(file: File) {
		const key = crypto.randomUUID();
		pending = [...pending, { key, name: file.name, size: file.size, percent: 0 }];
		const update = (patch: Partial<PendingUpload>) =>
			(pending = pending.map((item) => (item.key === key ? { ...item, ...patch } : item)));
		try {
			const stored = await fileService.upload(file, (percent) => update({ percent }));
			pending = pending.filter((item) => item.key !== key);
			count += 1;
			usedBytes += stored.size;
			if (page === 1 && order === '-created_at') files = [stored, ...files].slice(0, pageSize);
		} catch (err) {
			update({ error: message(err) });
		}
	}

	function dismissPending(key: string) {
		pending = pending.filter((item) => item.key !== key);
	}

	function toggle(id: number) {
		if (selected.has(id)) selected.delete(id);
		else selected.add(id);
	}

	function onItemClick(event: MouseEvent, file: StoredFile) {
		if (selecting || event.metaKey || event.ctrlKey) toggle(file.id);
		else openPreview(file);
	}

	/** Calls `onLongPress` after a 500ms hold; the click that ends the hold is swallowed. */
	function longPress(node: HTMLElement, onLongPress: () => void) {
		let timer: ReturnType<typeof setTimeout> | undefined;
		let fired = false;
		let touch = false;
		let origin = { x: 0, y: 0 };
		const cancel = () => clearTimeout(timer);
		const down = (event: PointerEvent) => {
			if (event.button !== 0) return;
			fired = false;
			touch = event.pointerType !== 'mouse';
			origin = { x: event.clientX, y: event.clientY };
			timer = setTimeout(() => {
				fired = true;
				navigator.vibrate?.(30);
				onLongPress();
			}, 500);
		};
		const move = (event: PointerEvent) => {
			if (Math.hypot(event.clientX - origin.x, event.clientY - origin.y) > 10) cancel();
		};
		const click = (event: MouseEvent) => {
			if (!fired) return;
			fired = false;
			event.stopPropagation();
			event.preventDefault();
		};
		const menu = (event: Event) => {
			if (touch) event.preventDefault();
		};
		const listeners: [string, EventListener, boolean?][] = [
			['pointerdown', down as EventListener],
			['pointermove', move as EventListener],
			['pointerup', cancel],
			['pointercancel', cancel],
			['pointerleave', cancel],
			['click', click as EventListener, true],
			['contextmenu', menu]
		];
		for (const [name, handler, capture] of listeners) node.addEventListener(name, handler, capture);
		return {
			update(next: () => void) {
				onLongPress = next;
			},
			destroy() {
				cancel();
				for (const [name, handler, capture] of listeners)
					node.removeEventListener(name, handler, capture);
			}
		};
	}

	function toggleAll() {
		const all = selected.size === files.length;
		selected.clear();
		if (!all) for (const file of files) selected.add(file.id);
	}

	async function download(file: StoredFile) {
		try {
			window.location.href = await fileService.downloadUrl(file.id);
		} catch (err) {
			error = message(err);
		}
	}

	async function downloadSelected() {
		error = '';
		if (selectedFiles.length === 1) return download(selectedFiles[0]);
		stopWatching?.();
		try {
			const taskId = await fileService.exportZip(selectedFiles.map((file) => file.id));
			zipProgress = { task_id: taskId, percent: 0, status: 'running', message: '', result: null };
			stopWatching = fileService.watchTask(taskId, (progress) => (zipProgress = progress));
		} catch (err) {
			error = message(err);
		}
	}

	async function remove(ids: number[]) {
		error = '';
		const results = await Promise.allSettled(ids.map((id) => fileService.remove(id)));
		const removed = new Set(ids.filter((_, index) => results[index].status === 'fulfilled'));
		usedBytes -= files
			.filter((file) => removed.has(file.id))
			.reduce((sum, file) => sum + file.size, 0);
		for (const id of removed) selected.delete(id);
		const failed = results.find((result) => result.status === 'rejected');
		if (failed) error = message((failed as PromiseRejectedResult).reason);
		// Refill the page from the next one.
		if (removed.size > 0) await load();
	}

	async function openPreview(file: StoredFile) {
		previewing = file;
		previewText = null;
		if (kindOf(file) === 'text' && file.preview_url) {
			try {
				const text = await (await fetch(file.preview_url)).text();
				if (previewing?.id === file.id) previewText = text.slice(0, 100_000);
			} catch {
				previewText = '';
			}
		}
	}

	function kindOf(file: { content_type: string; name: string }) {
		const type = file.content_type;
		if (type.startsWith('image/')) return 'image';
		if (type.startsWith('video/')) return 'video';
		if (type.startsWith('audio/')) return 'audio';
		if (type === 'application/pdf') return 'pdf';
		if (type.startsWith('text/') || /json|xml|csv|markdown/.test(type)) return 'text';
		return 'other';
	}

	// Freshly uploaded images show the original until the thumbnail is generated.
	function thumbnailOf(file: StoredFile) {
		return file.thumbnail_url ?? (kindOf(file) === 'image' ? file.preview_url : undefined);
	}

	function iconOf(file: StoredFile) {
		if (file.content_type === 'application/epub+zip' || /\.epub$/i.test(file.name)) return BookOpen;
		return (
			{ video: FileVideo, audio: FileAudio, text: FileText, pdf: FileText }[
				kindOf(file) as string
			] ?? FileIcon
		);
	}

	function formatDate(value: string, withTime = false) {
		const date = new Date(value);
		return withTime
			? date.toLocaleString(getLocale(), { dateStyle: 'medium', timeStyle: 'short' })
			: date.toLocaleDateString(getLocale());
	}

	function onKeydown(event: KeyboardEvent) {
		if (event.key !== 'Escape') return;
		if (previewing) previewing = null;
		else selected.clear();
	}

	onMount(() => {
		try {
			if (localStorage.getItem('files.view') === 'list') view = 'list';
			const saved = localStorage.getItem('files.order') as FileOrder | null;
			if (saved && orders.some(([value]) => value === saved)) order = saved;
			const size = Number(localStorage.getItem('files.page_size'));
			if (pageSizes.includes(size)) pageSize = size;
		} catch {
			// storage unavailable
		}
		load();
	});
	onDestroy(() => {
		stopWatching?.();
		clearTimeout(noticeTimer);
	});
</script>

<!-- Stop the browser from opening files dropped outside the list. -->
<svelte:window
	onkeydown={onKeydown}
	ondragover={(event) => hasFiles(event) && event.preventDefault()}
	ondrop={(event) => hasFiles(event) && event.preventDefault()}
/>

{#snippet checkbox(file: StoredFile, extra = '')}
	<input
		type="checkbox"
		class="pointer-events-none size-4 accent-primary {extra}"
		tabindex="-1"
		aria-hidden="true"
		checked={selected.has(file.id)}
	/>
{/snippet}

{#snippet progressBar(percent: number, failed = false)}
	<div class="h-1.5 w-full overflow-hidden rounded-full bg-muted">
		<div
			class="h-full bg-primary transition-all"
			class:bg-destructive={failed}
			style="width: {failed ? 100 : percent}%"
		></div>
	</div>
{/snippet}

<div
	class="relative container mx-auto min-h-[calc(100vh-8rem)] max-w-5xl px-4 py-12"
	role="region"
	aria-label={m['files.title']({})}
	ondragenter={onDragEnter}
	ondragover={onDragOver}
	ondragleave={onDragLeave}
	ondrop={onDrop}
>
	{#if dragDepth > 0}
		<div
			class="pointer-events-none absolute inset-2 z-40 flex flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed border-primary bg-primary/10 backdrop-blur-sm"
		>
			<Upload class="size-10 text-primary" />
			<p class="text-lg font-medium">{m['files.drop_here']({})}</p>
		</div>
	{/if}
	<div class="mb-6 flex flex-wrap items-end justify-between gap-4">
		<div>
			<h1 class="text-3xl font-bold">{m['files.title']({})}</h1>
			<p class="mt-2 text-muted-foreground">{m['files.description']({})}</p>
			{#if quotaBytes && !locked}
				<div class="mt-3 w-64 max-w-full space-y-1">
					{@render progressBar(
						Math.min(100, (usedBytes / quotaBytes) * 100),
						usedBytes >= quotaBytes
					)}
					<p class="text-xs text-muted-foreground">
						{m['files.usage']({ used: formatBytes(usedBytes), quota: formatBytes(quotaBytes) })}
					</p>
				</div>
			{/if}
		</div>
		<input bind:this={input} type="file" multiple class="hidden" onchange={handleUpload} />
		<Button onclick={() => input.click()} disabled={locked}>
			<Upload class="size-4" />
			{m['files.upload']({})}
		</Button>
	</div>

	{#if locked}
		<div
			class="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 p-4 text-sm"
		>
			<p class="flex min-w-0 flex-1 basis-64 items-center gap-2">
				<MailWarning class="size-5 shrink-0 text-amber-500" />
				{m['files.locked']({})}
			</p>
			<Button size="sm" href="/user/profile">{m['files.verify_now']({})}</Button>
		</div>
	{/if}

	{#if count > 0}
		<div class="mb-4 flex min-h-9 flex-wrap items-center gap-2 text-sm">
			{#if selecting}
				<!-- On phones the selection actions get their own row under sort and view. -->
				<div class="order-last flex w-full flex-wrap items-center gap-2 md:order-none md:w-auto">
					<label class="flex cursor-pointer items-center gap-2">
						<input
							type="checkbox"
							class="size-4 accent-primary"
							checked={selected.size === files.length}
							indeterminate={selected.size < files.length}
							onchange={toggleAll}
						/>
						{m['files.selected']({ count: selected.size })}
					</label>
					<Button
						size="sm"
						variant="outline"
						onclick={downloadSelected}
						disabled={zipProgress?.status === 'running'}
					>
						<Download class="size-4" />
						{m['files.download']({})}
					</Button>
					<Button
						size="sm"
						variant="outline"
						class="border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive dark:border-destructive/40 dark:hover:bg-destructive/20"
						onclick={() => remove([...selected])}
					>
						<Trash2 class="size-4" />
						{m['files.delete']({})}
					</Button>
					<Button size="sm" variant="ghost" onclick={() => selected.clear()}>
						{m['files.clear_selection']({})}
					</Button>
				</div>
			{/if}
			<label class="relative ml-auto flex items-center">
				<ArrowUpDown class="pointer-events-none absolute left-2.5 size-4 text-muted-foreground" />
				<select
					class="h-9 rounded-md border bg-background pr-2 pl-8 text-sm"
					aria-label={m['files.sort']({})}
					title={m['files.sort']({})}
					value={order}
					onchange={(event) => setOrder(event.currentTarget.value as FileOrder)}
				>
					{#each orders as [value, label] (value)}
						<option {value}>{label()}</option>
					{/each}
				</select>
			</label>
			<div class="flex rounded-md border">
				<Button
					variant={view === 'grid' ? 'secondary' : 'ghost'}
					size="icon"
					aria-label={m['files.view_grid']({})}
					onclick={() => setView('grid')}
				>
					<LayoutGrid class="size-4" />
				</Button>
				<Button
					variant={view === 'list' ? 'secondary' : 'ghost'}
					size="icon"
					aria-label={m['files.view_list']({})}
					onclick={() => setView('list')}
				>
					<List class="size-4" />
				</Button>
			</div>
		</div>
	{/if}

	{#if error}
		<p class="mb-4 rounded-md bg-destructive/10 p-3 text-sm text-destructive">{error}</p>
	{/if}

	{#if zipProgress}
		<Card class="mb-4">
			<CardContent class="space-y-2">
				<div class="flex justify-between gap-4 text-sm">
					<span>{zipProgress.message || m['files.export_waiting']({})}</span>
					<span>{zipProgress.percent}%</span>
				</div>
				{@render progressBar(zipProgress.percent, zipProgress.status === 'failed')}
				<div class="flex gap-2">
					{#if zipProgress.result?.download_url}
						<Button size="sm" href={zipProgress.result.download_url}>
							<Download class="size-4" />
							{m['files.download_zip']({})}
						</Button>
					{/if}
					{#if zipProgress.status !== 'running'}
						<Button size="sm" variant="ghost" onclick={() => (zipProgress = null)}>
							{m['files.close']({})}
						</Button>
					{/if}
				</div>
			</CardContent>
		</Card>
	{/if}

	{#if loading}
		{@const placeholders = Math.min(pageSize, 8)}
		<div class="animate-pulse" aria-busy="true" aria-label={m['files.loading']({})}>
			{#if view === 'grid'}
				<div class="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
					{#each { length: placeholders }, index (index)}
						<div class="overflow-hidden rounded-lg border bg-card">
							<div class="aspect-square bg-muted"></div>
							<div class="space-y-2 p-2">
								<div class="h-4 w-3/4 rounded bg-muted"></div>
								<div class="h-3 w-1/3 rounded bg-muted"></div>
							</div>
						</div>
					{/each}
				</div>
			{:else}
				<Card>
					<CardContent class="divide-y px-2">
						{#each { length: placeholders }, index (index)}
							<div class="flex items-center gap-3 px-2 py-3">
								<div class="size-10 shrink-0 rounded bg-muted"></div>
								<div class="flex-1 space-y-2">
									<div class="h-4 w-1/2 rounded bg-muted"></div>
									<div class="h-3 w-1/4 rounded bg-muted"></div>
								</div>
							</div>
						{/each}
					</CardContent>
				</Card>
			{/if}
		</div>
	{:else if files.length === 0 && pending.length === 0}
		<Card>
			<CardContent>
				<p class="py-10 text-center text-muted-foreground">{m['files.empty']({})}</p>
			</CardContent>
		</Card>
	{:else if view === 'grid'}
		<div class="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
			{#each pending as item (item.key)}
				<div class="flex flex-col overflow-hidden rounded-lg border bg-card">
					<div
						class="flex aspect-square flex-col items-center justify-center gap-3 bg-muted/50 p-4"
					>
						<Upload class="size-8 text-muted-foreground" />
						{@render progressBar(item.percent, !!item.error)}
						<span class="text-xs" class:text-destructive={item.error}>
							{item.error ?? `${item.percent}%`}
						</span>
					</div>
					<div class="flex items-center justify-between gap-2 p-2">
						<p class="truncate text-sm font-medium">{item.name}</p>
						{#if item.error}
							<button
								class="text-muted-foreground hover:text-foreground"
								aria-label={m['files.close']({})}
								onclick={() => dismissPending(item.key)}
							>
								<X class="size-4" />
							</button>
						{/if}
					</div>
				</div>
			{/each}
			{#each files as file (file.id)}
				{@const Icon = iconOf(file)}
				<button
					class="relative flex flex-col overflow-hidden rounded-lg border bg-card text-left transition-colors select-none [-webkit-touch-callout:none] hover:border-primary"
					class:border-primary={selected.has(file.id)}
					class:ring-2={selected.has(file.id)}
					class:ring-primary={selected.has(file.id)}
					aria-label={m['files.preview']({ name: file.name })}
					aria-pressed={selecting ? selected.has(file.id) : undefined}
					use:longPress={() => toggle(file.id)}
					onclick={(event) => onItemClick(event, file)}
				>
					<span class="flex aspect-square items-center justify-center overflow-hidden bg-muted/50">
						{#if thumbnailOf(file)}
							<img
								src={thumbnailOf(file)}
								alt={file.name}
								loading="lazy"
								draggable="false"
								class="size-full object-cover"
							/>
						{:else if kindOf(file) === 'video' && file.preview_url}
							<video
								src="{file.preview_url}#t=0.1"
								preload="metadata"
								muted
								class="pointer-events-none size-full object-cover"
							></video>
						{:else}
							<Icon class="size-10 text-muted-foreground" />
						{/if}
					</span>
					{#if selecting}
						<span class="absolute top-2 left-2 flex rounded bg-background/80 p-1">
							{@render checkbox(file)}
						</span>
					{/if}
					{#if file.share_token}
						<span
							class="absolute top-2 right-2 flex rounded bg-background/80 p-1"
							title={m['files.shared']({})}
						>
							<Link2 class="size-4 text-primary" />
						</span>
					{/if}
					<span class="block p-2">
						<span class="block truncate text-sm font-medium" title={file.name}>{file.name}</span>
						<span class="block text-xs text-muted-foreground">{formatBytes(file.size)}</span>
					</span>
				</button>
			{/each}
		</div>
	{:else}
		<Card>
			<CardContent class="px-2">
				<ul class="divide-y">
					{#each pending as item (item.key)}
						<li class="flex items-center gap-3 px-2 py-3">
							<Upload class="size-5 shrink-0 text-muted-foreground" />
							<div class="min-w-0 flex-1 space-y-1">
								<p class="truncate font-medium">{item.name}</p>
								{@render progressBar(item.percent, !!item.error)}
							</div>
							<span class="w-24 shrink-0 text-right text-sm" class:text-destructive={item.error}>
								{item.error ? m['files.upload_failed']({}) : `${item.percent}%`}
							</span>
							{#if item.error}
								<Button
									variant="ghost"
									size="icon"
									aria-label={m['files.close']({})}
									onclick={() => dismissPending(item.key)}
								>
									<X class="size-4" />
								</Button>
							{/if}
						</li>
					{/each}
					{#each files as file (file.id)}
						{@const Icon = iconOf(file)}
						<li
							class="flex items-center gap-3 rounded-md px-2 py-2"
							class:bg-muted={selected.has(file.id)}
						>
							<button
								class="flex min-w-0 flex-1 items-center gap-3 text-left select-none [-webkit-touch-callout:none]"
								aria-pressed={selecting ? selected.has(file.id) : undefined}
								use:longPress={() => toggle(file.id)}
								onclick={(event) => onItemClick(event, file)}
							>
								{#if selecting}
									{@render checkbox(file, 'shrink-0')}
								{/if}
								<span
									class="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded bg-muted"
								>
									{#if thumbnailOf(file)}
										<img
											src={thumbnailOf(file)}
											alt=""
											loading="lazy"
											draggable="false"
											class="size-full object-cover"
										/>
									{:else}
										<Icon class="size-5 text-muted-foreground" />
									{/if}
								</span>
								<span class="min-w-0">
									<span class="block truncate font-medium">{file.name}</span>
									<span class="block text-sm text-muted-foreground">
										{formatBytes(file.size)} · {formatDate(file.created_at)}
									</span>
								</span>
							</button>
							<div class="flex shrink-0 gap-1">
								<Button
									variant="ghost"
									size="icon"
									aria-label={m['files.download']({})}
									onclick={() => download(file)}
								>
									<Download class="size-4" />
								</Button>
								<Button
									variant="ghost"
									size="icon"
									aria-label={m['files.copy_link']({})}
									title={m['files.copy_link']({})}
									class={file.share_token ? 'text-primary' : ''}
									onclick={() => copyLink(file)}
								>
									<Link2 class="size-4" />
								</Button>
								<Button
									variant="ghost"
									size="icon"
									class="text-destructive hover:bg-destructive/10 hover:text-destructive"
									aria-label={m['files.delete']({})}
									onclick={() => remove([file.id])}
								>
									<Trash2 class="size-4" />
								</Button>
							</div>
						</li>
					{/each}
				</ul>
			</CardContent>
		</Card>
	{/if}

	{#if count > 0}
		<div class="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm">
			<label class="flex items-center gap-2 text-muted-foreground">
				{m['files.per_page']({})}
				<select
					class="h-9 rounded-md border bg-background px-2 text-foreground"
					value={pageSize}
					onchange={(event) => setPageSize(Number(event.currentTarget.value))}
				>
					{#each pageSizes as size (size)}
						<option value={size}>{size}</option>
					{/each}
				</select>
			</label>
			<div class="flex items-center gap-2">
				<span class="text-muted-foreground">
					{m['files.page_info']({
						from: (page - 1) * pageSize + 1,
						to: Math.min(page * pageSize, count),
						count
					})}
				</span>
				<Button
					variant="outline"
					size="icon"
					aria-label={m['files.previous_page']({})}
					disabled={page <= 1 || loading}
					onclick={() => goTo(page - 1)}
				>
					<ChevronLeft class="size-4" />
				</Button>
				<span class="min-w-12 text-center">{page} / {totalPages}</span>
				<Button
					variant="outline"
					size="icon"
					aria-label={m['files.next_page']({})}
					disabled={page >= totalPages || loading}
					onclick={() => goTo(page + 1)}
				>
					<ChevronRight class="size-4" />
				</Button>
			</div>
		</div>
	{/if}
</div>

{#if previewing}
	{@const file = previewing}
	{@const kind = kindOf(file)}
	<div
		class="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
		role="presentation"
		onclick={() => (previewing = null)}
	>
		<div
			class="flex max-h-full w-full max-w-4xl flex-col overflow-hidden rounded-lg bg-background shadow-xl"
			role="dialog"
			aria-modal="true"
			aria-label={file.name}
			tabindex="-1"
			onclick={(event) => event.stopPropagation()}
			onkeydown={(event) => event.stopPropagation()}
		>
			<div class="flex items-center justify-between gap-4 border-b p-3">
				<div class="min-w-0">
					<p class="truncate font-medium">{file.name}</p>
					<p class="text-xs text-muted-foreground">
						{formatBytes(file.size)} · {m['files.created_at']({
							time: formatDate(file.created_at, true)
						})}
					</p>
				</div>
				<div class="flex shrink-0 gap-1">
					{#if file.share_token}
						<Button
							variant="ghost"
							size="icon"
							aria-label={m['files.stop_sharing']({})}
							title={m['files.stop_sharing']({})}
							onclick={() => stopSharing(file)}
						>
							<Link2Off class="size-4" />
						</Button>
					{/if}
					<Button
						variant="ghost"
						size="icon"
						aria-label={m['files.copy_link']({})}
						title={m['files.copy_link']({})}
						class={file.share_token ? 'text-primary' : ''}
						onclick={() => copyLink(file)}
					>
						<Link2 class="size-4" />
					</Button>
					<Button
						variant="ghost"
						size="icon"
						aria-label={m['files.download']({})}
						onclick={() => download(file)}
					>
						<Download class="size-4" />
					</Button>
					<Button
						variant="ghost"
						size="icon"
						aria-label={m['files.close']({})}
						onclick={() => (previewing = null)}
					>
						<X class="size-4" />
					</Button>
				</div>
			</div>
			<div class="flex min-h-0 flex-1 items-center justify-center overflow-auto bg-muted/30">
				{#if !file.preview_url || kind === 'other'}
					<p class="p-10 text-muted-foreground">{m['files.no_preview']({})}</p>
				{:else if kind === 'image'}
					<img src={file.preview_url} alt={file.name} class="max-h-[80vh] object-contain" />
				{:else if kind === 'video'}
					<!-- svelte-ignore a11y_media_has_caption -->
					<video src={file.preview_url} controls autoplay class="max-h-[80vh] w-full"></video>
				{:else if kind === 'audio'}
					<audio src={file.preview_url} controls autoplay class="m-10 w-full max-w-md"></audio>
				{:else if kind === 'pdf'}
					<iframe src={file.preview_url} title={file.name} class="h-[80vh] w-full"></iframe>
				{:else if previewText === null}
					<p class="p-10 text-muted-foreground">{m['files.loading']({})}</p>
				{:else}
					<pre
						class="max-h-[80vh] w-full overflow-auto p-4 text-sm whitespace-pre-wrap">{previewText}</pre>
				{/if}
			</div>
		</div>
	</div>
{/if}

{#if notice}
	<div
		class="fixed bottom-6 left-1/2 z-[60] max-w-[calc(100vw-2rem)] -translate-x-1/2 rounded-full bg-foreground px-4 py-2 text-sm text-background shadow-lg"
		role="status"
	>
		{notice}
	</div>
{/if}
