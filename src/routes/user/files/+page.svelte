<script lang="ts">
	import PageTitle from '#lib/components/app/page-title.svelte';
	import { onDestroy, onMount, tick, untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { SvelteSet } from 'svelte/reactivity';
	import { Dialog } from 'bits-ui';
	import { formatBytes } from '#lib/utils.js';
	import { canStoreFiles } from '#lib/services/auth.js';
	import { useUserProfile } from '#lib/hooks/use-user-profile.svelte.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Card, CardContent } from '#lib/components/ui/card/index.js';
	import {
		ContextMenu,
		type MenuEntry,
		type MenuState
	} from '#lib/components/app/context-menu/index.js';
	import { MoveDialog } from '#lib/components/app/move-dialog/index.js';
	import { SelectionBar, SelectionBarAction } from '#lib/components/app/selection-bar/index.js';
	import SortHeader from '#lib/components/app/sort-header.svelte';
	import {
		fileService,
		folderService,
		type FileOrder,
		type ConflictPolicy,
		type Folder,
		type StoredFile,
		type TaskProgress
	} from '#lib/services/file.js';
	import * as m from '#lib/paraglide/messages.js';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import {
		ArrowUpDown,
		BookOpen,
		CheckCircle2,
		ChevronRight,
		Download,
		Eye,
		File as FileIcon,
		FileAudio,
		FileText,
		FileVideo,
		Folder as FolderIcon,
		FolderInput,
		FolderPlus,
		FolderUp,
		LayoutGrid,
		Link2,
		Link2Off,
		List,
		ListFilter,
		LoaderCircle,
		MailWarning,
		MoreVertical,
		Pencil,
		Plus,
		RotateCw,
		Search,
		Trash2,
		Upload,
		X
	} from '@lucide/svelte';

	type View = 'grid' | 'list';
	type Entry =
		| { kind: 'folder'; key: string; id: number; name: string; folder: Folder }
		| { kind: 'file'; key: string; id: number; name: string; file: StoredFile };
	interface PendingUpload {
		key: string;
		name: string;
		percent: number;
		error?: string;
		done?: boolean;
		file: File;
		target: number | null;
		policy: ConflictPolicy;
	}
	/** A file headed for a folder; `target` null is the top level. */
	interface UploadItem {
		file: File;
		target: number | null;
	}
	type ConflictChoice = 'replace' | 'keep_both' | 'skip';
	/** A file picked or dropped with the folders it sits in, relative to where it was dropped. */
	interface TreeFile {
		file: File;
		dirs: string[];
	}

	const pageSize = 48;

	let files = $state<StoredFile[]>([]);
	let folders = $state<Folder[]>([]);
	let count = $state(0);
	let query = $state('');
	let path = $state<{ id: number; name: string }[]>([]);
	let loading = $state(true);
	let loadingMore = $state(false);
	let searchTimer: ReturnType<typeof setTimeout> | undefined;
	const me = useUserProfile();
	// Unknown until the profile loads, so uploads are not flashed as disabled.
	const locked = $derived(!!me.data && !canStoreFiles(me.data));
	let usedBytes = $state(0);
	let quotaBytes = $state<number | null>(null);
	let pending = $state<PendingUpload[]>([]);
	let onlyFailed = $state(false);
	const selected = new SvelteSet<string>();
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
	let fileInput: HTMLInputElement;
	let folderInput: HTMLInputElement;

	let menu = $state<MenuState | null>(null);
	let naming = $state<{ entry: Entry | null; value: string } | null>(null);
	let nameInput = $state<HTMLInputElement>();
	let saving = $state(false);
	let moving = $state(false);
	let confirmingDelete = $state(false);
	// Items the open menu or dialog acts on: the selection, or one item from its menu.
	let acting = $state<Entry[]>([]);

	const folderId = $derived.by(() => {
		const value = Number(page.url.searchParams.get('folder'));
		return Number.isInteger(value) && value > 0 ? value : null;
	});
	const searching = $derived(query.trim() !== '');

	function fileEntry(file: StoredFile): Entry {
		return { kind: 'file', key: `f${file.id}`, id: file.id, name: file.name, file };
	}

	const sortedFolders = $derived.by(() => {
		const byName = (a: Folder, b: Folder) =>
			a.name.localeCompare(b.name, getLocale(), { numeric: true, sensitivity: 'base' });
		const list = [...folders];
		if (order === '-name') return list.sort((a, b) => byName(b, a));
		if (order === 'created_at') return list.sort((a, b) => a.id - b.id);
		if (order === '-created_at') return list.sort((a, b) => b.id - a.id);
		return list.sort(byName);
	});
	const entries = $derived<Entry[]>([
		...sortedFolders.map((folder) => ({
			kind: 'folder' as const,
			key: `d${folder.id}`,
			id: folder.id,
			name: folder.name,
			folder
		})),
		...files.map(fileEntry)
	]);
	const selectedEntries = $derived(entries.filter((entry) => selected.has(entry.key)));
	const selecting = $derived(selected.size > 0);
	const hasMore = $derived(files.length < count);
	const running = $derived(pending.filter((item) => !item.done && !item.error).length);
	const failed = $derived(pending.filter((item) => item.error).length);
	const showFailed = $derived(onlyFailed && failed > 0);
	const shownUploads = $derived(showFailed ? pending.filter((item) => item.error) : pending);

	function message(err: unknown) {
		return err instanceof Error ? err.message : String(err);
	}

	function showNotice(text: string) {
		notice = text;
		clearTimeout(noticeTimer);
		noticeTimer = setTimeout(() => (notice = ''), 3000);
	}

	let loadId = 0;

	/** Starts the folder over from the top, e.g. after navigating or when the sort or search changes. */
	async function load() {
		const id = ++loadId;
		loading = true;
		loadingMore = false;
		selected.clear();
		error = '';
		try {
			const [list, dirs] = await Promise.all([
				fileService.list(1, pageSize, order, query, folderId),
				folderService.list(folderId, query)
			]);
			if (id !== loadId) return;
			files = list.items;
			folders = dirs;
			count = list.count;
			usedBytes = list.used_bytes;
			quotaBytes = list.quota_bytes;
		} catch (err) {
			if (id === loadId) error = message(err);
		} finally {
			if (id === loadId) loading = false;
		}
	}

	async function loadPath(id: number | null) {
		if (id === null) {
			path = [];
			return;
		}
		try {
			const folder = await folderService.get(id);
			if (id === folderId) path = folder.path ?? [];
		} catch (err) {
			error = message(err);
			await goto('/user/files', { replaceState: true });
		}
	}

	async function loadMore() {
		if (loading || loadingMore || !hasMore) return;
		const id = loadId;
		loadingMore = true;
		try {
			// Deletes and uploads shift offsets, so refetch the page holding the next file and skip repeats.
			const list = await fileService.list(
				Math.floor(files.length / pageSize) + 1,
				pageSize,
				order,
				query,
				folderId
			);
			if (id !== loadId) return;
			const known = new Set(files.map((file) => file.id));
			files = [...files, ...list.items.filter((file) => !known.has(file.id))];
			count = list.count;
		} catch (err) {
			error = message(err);
		} finally {
			if (id === loadId) loadingMore = false;
		}
	}

	/** Loads the next page whenever the node scrolls near the viewport. */
	function loadOnView(node: HTMLElement) {
		const observer = new IntersectionObserver(
			(items) => items.some((item) => item.isIntersecting) && loadMore(),
			{ rootMargin: '600px' }
		);
		observer.observe(node);
		return { destroy: () => observer.disconnect() };
	}

	function onSearch(value: string) {
		query = value;
		clearTimeout(searchTimer);
		searchTimer = setTimeout(load, 300);
	}

	function clearSearch() {
		clearTimeout(searchTimer);
		query = '';
		load();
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

	const setSortOrder = (next: string) => setOrder(next as FileOrder);

	function setOrder(next: FileOrder) {
		order = next;
		remember('files.order', next);
		load();
	}

	function folderHref(id: number | null) {
		return id === null ? '/user/files' : `/user/files?folder=${id}`;
	}

	// Selection

	let anchor: string | null = null;

	function toggle(event: MouseEvent, key: string) {
		const on = !selected.has(key);
		const from = event.shiftKey && anchor ? entries.findIndex((entry) => entry.key === anchor) : -1;
		const to = entries.findIndex((entry) => entry.key === key);
		const range =
			from < 0
				? [key]
				: entries.slice(Math.min(from, to), Math.max(from, to) + 1).map((entry) => entry.key);
		for (const item of range) {
			if (on) selected.add(item);
			else selected.delete(item);
		}
		anchor = key;
	}

	function toggleAll() {
		if (selected.size === entries.length) selected.clear();
		else for (const entry of entries) selected.add(entry.key);
	}

	function open(entry: Entry) {
		if (entry.kind === 'folder') goto(folderHref(entry.id));
		else openPreview(entry.file);
	}

	// Menus

	function actOn(items: Entry[], action: () => void) {
		return () => {
			acting = items;
			action();
		};
	}

	function itemMenu(items: Entry[]): MenuEntry[] {
		const remove: MenuEntry = {
			label: m['files.delete']({}),
			icon: Trash2,
			danger: true,
			onSelect: actOn(items, () => (confirmingDelete = true))
		};
		const move: MenuEntry = {
			label: m['files.move']({}),
			icon: FolderInput,
			onSelect: actOn(items, () => (moving = true))
		};
		const download: MenuEntry = {
			label: m['files.download']({}),
			icon: Download,
			disabled: zipProgress?.status === 'running',
			onSelect: () => downloadEntries(items)
		};
		if (items.length !== 1) return [download, move, 'separator', remove];

		const entry = items[0];
		const rename: MenuEntry = {
			label: m['files.rename']({}),
			icon: Pencil,
			onSelect: () => startRename(entry)
		};
		const openItem: MenuEntry = {
			label: m['files.open']({}),
			icon: entry.kind === 'folder' ? FolderIcon : Eye,
			onSelect: () => open(entry)
		};
		if (entry.kind === 'folder') {
			return [openItem, 'separator', download, rename, move, 'separator', remove];
		}
		const file = entry.file;
		return [
			openItem,
			download,
			'separator',
			rename,
			{ label: m['files.copy_link']({}), icon: Link2, onSelect: () => copyLink(file) },
			...(file.share_token
				? [
						{
							label: m['files.stop_sharing']({}),
							icon: Link2Off,
							onSelect: () => stopSharing(file)
						}
					]
				: []),
			move,
			'separator',
			remove
		];
	}

	function newMenu(): MenuEntry[] {
		return [
			{ label: m['files.new_folder']({}), icon: FolderPlus, onSelect: startCreateFolder },
			'separator',
			{
				label: m['files.upload_files']({}),
				icon: Upload,
				disabled: locked,
				onSelect: () => fileInput.click()
			},
			{
				label: m['files.upload_folder']({}),
				icon: FolderUp,
				disabled: locked,
				onSelect: () => folderInput.click()
			}
		];
	}

	function openMenuBelow(element: HTMLElement, entries: MenuEntry[]) {
		const rect = element.getBoundingClientRect();
		menu = { x: rect.left, y: rect.bottom + 4, entries };
	}

	function onMoreClick(event: MouseEvent, entry: Entry) {
		event.stopPropagation();
		openMenuBelow(event.currentTarget as HTMLElement, itemMenu([entry]));
	}

	// Naming

	function startCreateFolder() {
		naming = { entry: null, value: m['files.untitled_folder']({}) };
		focusName(naming.value.length);
	}

	function startRename(entry: Entry) {
		naming = { entry, value: entry.name };
		const dot = entry.kind === 'file' ? entry.name.lastIndexOf('.') : -1;
		focusName(dot > 0 ? dot : entry.name.length);
	}

	/** Selects the name up to its extension, as file managers do. */
	async function focusName(end: number) {
		await tick();
		setTimeout(() => {
			nameInput?.focus();
			nameInput?.setSelectionRange(0, end);
		});
	}

	async function submitName(event: SubmitEvent) {
		event.preventDefault();
		if (!naming) return;
		const { entry } = naming;
		const name = naming.value.trim();
		if (!name) return;
		saving = true;
		error = '';
		try {
			if (entry === null) {
				const folder = await folderService.create(name, folderId);
				if (!searching) folders = [...folders, folder];
				showNotice(m['files.folder_created']({}));
			} else if (entry.kind === 'folder') {
				const folder = await folderService.rename(entry.id, name);
				folders = folders.map((item) => (item.id === folder.id ? folder : item));
				showNotice(m['files.renamed']({}));
			} else {
				const file = await fileService.rename(entry.id, name);
				patchFile(entry.id, { name: file.name });
				showNotice(m['files.renamed']({}));
			}
			naming = null;
		} catch (err) {
			error = message(err);
			naming = null;
		} finally {
			saving = false;
		}
	}

	// Sharing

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

	// Moving

	function idsOf(items: Entry[]) {
		return {
			fileIds: items.filter((entry) => entry.kind === 'file').map((entry) => entry.id),
			folderIds: items.filter((entry) => entry.kind === 'folder').map((entry) => entry.id)
		};
	}

	async function moveActing(target: { id: number | null; name: string }) {
		const { fileIds, folderIds } = idsOf(acting);
		if (target.id !== null && folderIds.includes(target.id)) return;
		error = '';
		try {
			await fileService.move(fileIds, folderIds, target.id);
			if (target.id !== folderId || searching) {
				files = files.filter((file) => !fileIds.includes(file.id));
				folders = folders.filter((folder) => !folderIds.includes(folder.id));
				count -= fileIds.length;
			}
			for (const entry of acting) selected.delete(entry.key);
			showNotice(m['files.moved']({ name: target.name }));
		} catch (err) {
			error = message(err);
		}
	}

	// Uploading

	// Counts drops and picks still being read or checked, before their uploads show up.
	let preparing = $state(0);

	async function prepare(work: () => Promise<void>) {
		preparing += 1;
		try {
			await work();
		} finally {
			preparing -= 1;
		}
	}

	function handleFiles(event: Event) {
		const chosen = Array.from((event.currentTarget as HTMLInputElement).files ?? []);
		fileInput.value = '';
		error = '';
		prepare(() => uploadBatch(chosen.map((file) => ({ file, target: folderId }))));
	}

	// Set while the "file already exists" dialog waits for an answer.
	let conflict = $state<{
		names: string[];
		resolve: (choice: ConflictChoice | null) => void;
	} | null>(null);

	let showAllConflicts = $state(false);

	function askConflict(names: string[]) {
		showAllConflicts = false;
		return new Promise<ConflictChoice | null>((resolve) => (conflict = { names, resolve }));
	}

	function answerConflict(choice: ConflictChoice | null) {
		conflict?.resolve(choice);
		conflict = null;
	}

	/** Asks once what to do with names already taken in their folder, then uploads. */
	async function uploadBatch(items: UploadItem[]) {
		const taken: UploadItem[] = [];
		try {
			const targets = [...new Set(items.map((item) => item.target))];
			for (const target of targets) {
				const group = items.filter((item) => item.target === target);
				const existing = await fileService.conflicts(
					target,
					group.map((item) => item.file.name)
				);
				for (const item of group) if (existing.includes(item.file.name)) taken.push(item);
			}
		} catch (err) {
			error = message(err);
			return;
		}
		let choice: ConflictChoice | null = 'keep_both';
		if (taken.length > 0) {
			choice = await askConflict(taken.map((item) => item.file.name));
			if (choice === null) return;
		}
		for (const item of items) {
			if (!taken.includes(item)) uploadOne(item.file, item.target, 'keep_both');
			else if (choice !== 'skip') uploadOne(item.file, item.target, choice);
		}
	}

	function handleFolder(event: Event) {
		const chosen = Array.from((event.currentTarget as HTMLInputElement).files ?? []);
		folderInput.value = '';
		error = '';
		prepare(() =>
			uploadTree(
				chosen.map((file) => ({
					file,
					dirs: (file.webkitRelativePath || file.name).split('/').slice(0, -1)
				}))
			)
		);
	}

	/** Recreates the dropped or picked folders here, merging into folders of the same name, then uploads. */
	async function uploadTree(items: TreeFile[]) {
		const base = folderId;
		const created: Record<string, number> = {};
		const children: Record<string, Folder[]> = {};
		const batch: UploadItem[] = [];
		try {
			for (const item of items) {
				let parent = base;
				let key = '';
				for (const name of item.dirs) {
					key += `/${name}`;
					let id: number | undefined = created[key];
					if (id === undefined) {
						const siblings = (children[String(parent)] ??= await folderService.list(parent));
						let folder = siblings.find((sibling) => sibling.name === name);
						if (!folder) {
							folder = await folderService.create(name, parent);
							siblings.push(folder);
							if (parent === folderId && !searching) folders = [...folders, folder];
						}
						id = folder.id;
						created[key] = id;
					}
					parent = id;
				}
				batch.push({ file: item.file, target: parent });
			}
		} catch (err) {
			error = message(err);
			return;
		}
		uploadBatch(batch);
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

	async function onDrop(event: DragEvent) {
		if (!hasFiles(event)) return;
		event.preventDefault();
		dragDepth = 0;
		error = '';
		// Entries must be read before the first await, while the drop data is still available.
		const items = Array.from(event.dataTransfer?.items ?? []).filter(
			(item) => item.kind === 'file'
		);
		const roots = items.map((item) => item.webkitGetAsEntry?.() ?? item.getAsFile());
		await prepare(async () => {
			const tree: TreeFile[] = [];
			for (const root of roots) {
				if (root instanceof File) tree.push({ file: root, dirs: [] });
				else if (root) await walk(root, [], tree);
			}
			await uploadTree(tree);
		});
	}

	async function walk(entry: FileSystemEntry, dirs: string[], out: TreeFile[]) {
		if (entry.isFile) {
			const file = await new Promise<File>((resolve, reject) =>
				(entry as FileSystemFileEntry).file(resolve, reject)
			);
			out.push({ file, dirs });
		} else if (entry.isDirectory) {
			const reader = (entry as FileSystemDirectoryEntry).createReader();
			let batch: FileSystemEntry[];
			do {
				batch = await new Promise((resolve, reject) => reader.readEntries(resolve, reject));
				for (const child of batch) await walk(child, [...dirs, entry.name], out);
			} while (batch.length > 0);
		}
	}

	function uploadOne(file: File, target: number | null, policy: ConflictPolicy) {
		const key = crypto.randomUUID();
		pending = [...pending, { key, name: file.name, percent: 0, file, target, policy }];
		return runUpload(key, file, target, policy);
	}

	function retryUpload(item: PendingUpload) {
		return runUpload(item.key, item.file, item.target, item.policy);
	}

	async function runUpload(key: string, file: File, target: number | null, policy: ConflictPolicy) {
		const update = (patch: Partial<PendingUpload>) =>
			(pending = pending.map((item) => (item.key === key ? { ...item, ...patch } : item)));
		update({ percent: 0, error: undefined });
		try {
			const stored = await fileService.upload(
				file,
				(percent) => update({ percent }),
				target,
				policy
			);
			update({ percent: 100, done: true, name: stored.name });
			usedBytes += stored.size;
			if (policy === 'replace' && target === folderId) {
				const replaced = files.filter((item) => item.name === stored.name);
				usedBytes -= replaced.reduce((sum, item) => sum + item.size, 0);
				count -= replaced.length;
				files = files.filter((item) => item.name !== stored.name);
			}
			if (target === folderId && order === '-created_at' && !searching) {
				count += 1;
				files = [stored, ...files];
			}
		} catch (err) {
			update({ error: message(err) });
		}
	}

	function closeUploads() {
		pending = pending.filter((item) => !item.done && !item.error);
		onlyFailed = false;
	}

	function retryFailed() {
		for (const item of pending.filter((entry) => entry.error)) retryUpload(item);
	}

	// Downloading and deleting

	async function download(file: StoredFile) {
		try {
			window.location.href = await fileService.downloadUrl(file.id);
		} catch (err) {
			error = message(err);
		}
	}

	async function downloadEntries(items: Entry[]) {
		error = '';
		const { fileIds, folderIds } = idsOf(items);
		if (fileIds.length === 1 && folderIds.length === 0) {
			const entry = items[0];
			if (entry.kind === 'file') return download(entry.file);
		}
		stopWatching?.();
		try {
			const taskId = await fileService.exportZip(fileIds, folderIds);
			zipProgress = { task_id: taskId, percent: 0, status: 'running', message: '', result: null };
			stopWatching = fileService.watchTask(taskId, (progress) => (zipProgress = progress));
		} catch (err) {
			error = message(err);
		}
	}

	async function removeActing() {
		confirmingDelete = false;
		error = '';
		const targets = acting;
		const results = await Promise.allSettled(
			targets.map((entry) =>
				entry.kind === 'folder' ? folderService.remove(entry.id) : fileService.remove(entry.id)
			)
		);
		const removed = new Set(
			targets.filter((_, index) => results[index].status === 'fulfilled').map((e) => e.key)
		);
		const failed = results.find((result) => result.status === 'rejected');
		if ([...removed].some((key) => key.startsWith('d'))) {
			// Folder contents are not loaded, so refresh the usage with the list.
			await load();
		} else {
			usedBytes -= files
				.filter((file) => removed.has(`f${file.id}`))
				.reduce((sum, file) => sum + file.size, 0);
			files = files.filter((file) => !removed.has(`f${file.id}`));
			count -= removed.size;
			for (const key of removed) selected.delete(key);
		}
		if (failed) error = message((failed as PromiseRejectedResult).reason);
		else showNotice(m['files.deleted']({}));
	}

	// Preview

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
		if (event.key === 'Escape' && previewing) {
			previewing = null;
			return;
		}
	}

	let mounted = false;
	$effect(() => {
		const id = folderId;
		if (!mounted) return;
		untrack(() => {
			clearTimeout(searchTimer);
			query = '';
			load();
			loadPath(id);
		});
	});

	onMount(() => {
		try {
			if (localStorage.getItem('files.view') === 'list') view = 'list';
			const saved = localStorage.getItem('files.order') as FileOrder | null;
			if (saved && orders.some(([value]) => value === saved)) order = saved;
		} catch {
			// storage unavailable
		}
		mounted = true;
		load();
		loadPath(folderId);
	});
	onDestroy(() => {
		stopWatching?.();
		clearTimeout(noticeTimer);
		clearTimeout(searchTimer);
	});
</script>

<PageTitle parts={[path.at(-1)?.name, m['files.title']({})]} />

<!-- Stop the browser from opening files dropped outside the list. -->
<svelte:window
	onkeydown={onKeydown}
	ondragover={(event) => hasFiles(event) && event.preventDefault()}
	ondrop={(event) => hasFiles(event) && event.preventDefault()}
/>

{#snippet progressBar(percent: number, failed = false)}
	<div class="h-1.5 w-full overflow-hidden rounded-full bg-muted">
		<div
			class="h-full bg-primary transition-all"
			class:bg-destructive={failed}
			style="width: {failed ? 100 : percent}%"
		></div>
	</div>
{/snippet}

{#snippet itemCheckbox(entry: Entry, active: boolean)}
	<input
		type="checkbox"
		class="size-4 shrink-0 cursor-pointer accent-primary"
		aria-label={m['files.select_item']({ name: entry.name })}
		checked={active}
		onclick={(event) => toggle(event, entry.key)}
	/>
{/snippet}

{#snippet moreButton(entry: Entry, extra = '')}
	<button
		type="button"
		class="flex size-8 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none {extra}"
		aria-label={m['files.more_actions']({})}
		title={m['files.more_actions']({})}
		onclick={(event) => onMoreClick(event, entry)}
	>
		<MoreVertical class="size-4" />
	</button>
{/snippet}

<div
	class="relative app-container min-h-[calc(100vh-8rem)] pt-6 pb-24 sm:py-12"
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
	<div class="mb-4 flex flex-wrap items-end justify-between gap-4 sm:mb-6">
		<div class="min-w-0 flex-1 sm:flex-none">
			<h1 class="text-2xl font-bold sm:text-3xl">{m['files.title']({})}</h1>
			<p class="mt-2 hidden text-muted-foreground sm:block">{m['files.description']({})}</p>
			{#if quotaBytes && !locked}
				<div class="mt-2 w-full space-y-1 sm:mt-3 sm:w-64">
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
		<input bind:this={fileInput} type="file" multiple class="hidden" onchange={handleFiles} />
		<input
			bind:this={folderInput}
			type="file"
			webkitdirectory
			class="hidden"
			onchange={handleFolder}
		/>
		<Button
			class="hidden rounded-full px-5 shadow-sm sm:inline-flex"
			onclick={(event: MouseEvent) => openMenuBelow(event.currentTarget as HTMLElement, newMenu())}
		>
			<Plus class="size-4" />
			{m['files.new']({})}
		</Button>
	</div>

	<!-- Phones get a floating "New" button within thumb reach. -->
	<button
		class="fixed right-5 bottom-6 z-40 flex size-14 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-lg transition-transform active:scale-95 sm:hidden"
		class:hidden={selecting}
		aria-label={m['files.new']({})}
		onclick={(event: MouseEvent) => {
			const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
			menu = { x: rect.right, y: rect.top - 8, entries: newMenu() };
		}}
	>
		<Plus class="size-6" />
	</button>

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

	<div class="mb-3 flex min-h-9 flex-wrap items-center gap-2 text-sm">
		<label class="relative flex min-w-0 flex-1 basis-0 items-center sm:basis-56">
			<Search class="pointer-events-none absolute left-2.5 size-4 text-muted-foreground" />
			<input
				type="search"
				class="h-9 w-full rounded-md border bg-background pr-8 pl-8 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-search-cancel-button]:hidden"
				placeholder={m['files.search']({})}
				aria-label={m['files.search']({})}
				value={query}
				oninput={(event) => onSearch(event.currentTarget.value)}
			/>
			{#if query}
				<button
					class="absolute right-2 text-muted-foreground hover:text-foreground"
					aria-label={m['files.clear_search']({})}
					onclick={clearSearch}
				>
					<X class="size-4" />
				</button>
			{/if}
		</label>
		<label class="relative flex items-center sm:ml-auto">
			<ArrowUpDown class="pointer-events-none absolute left-2.5 size-4 text-muted-foreground" />
			<select
				class="h-9 w-9 rounded-md border bg-background pl-8 text-sm text-transparent max-sm:bg-none sm:w-auto sm:pr-8 sm:text-foreground"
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
		<Button
			variant="outline"
			size="icon"
			class="sm:hidden"
			aria-label={view === 'grid' ? m['files.view_list']({}) : m['files.view_grid']({})}
			onclick={() => setView(view === 'grid' ? 'list' : 'grid')}
		>
			{#if view === 'grid'}
				<List class="size-4" />
			{:else}
				<LayoutGrid class="size-4" />
			{/if}
		</Button>
		<div class="hidden rounded-md border sm:flex">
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

	<div class="mb-4 flex min-h-10 flex-wrap items-center gap-2">
		<nav
			class="-ml-2 flex min-w-0 flex-1 items-center gap-1 overflow-x-auto text-base whitespace-nowrap sm:text-lg"
			aria-label={m['files.location']({})}
		>
			{#if searching}
				<span class="px-2 py-1 font-medium">{m['files.search_results']({})}</span>
			{:else}
				<a
					href="/user/files"
					class="rounded-md px-2 py-1 hover:bg-accent"
					class:font-medium={path.length === 0}
				>
					{m['files.my_files']({})}
				</a>
				{#each path as crumb, index (crumb.id)}
					{@const last = index === path.length - 1}
					<ChevronRight class="size-5 shrink-0 text-muted-foreground" />
					<a
						href={folderHref(crumb.id)}
						class="max-w-56 truncate rounded-md px-2 py-1 hover:bg-accent"
						class:font-medium={last}
						aria-current={last ? 'page' : undefined}
					>
						{crumb.name}
					</a>
				{/each}
			{/if}
		</nav>
	</div>

	{#if error}
		<p class="mb-4 rounded-md bg-destructive/10 p-3 text-sm text-destructive" role="alert">
			{error}
		</p>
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
		{@const placeholders = 8}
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
	{:else if entries.length === 0}
		<div class="flex flex-col items-center gap-3 py-16 text-center text-muted-foreground">
			<FolderIcon class="size-14 opacity-40" />
			<p>
				{#if searching}
					{m['files.no_results']({ query: query.trim() })}
				{:else if folderId !== null}
					{m['files.folder_empty']({})}
				{:else}
					{m['files.empty']({})}
				{/if}
			</p>
		</div>
	{:else if view === 'grid'}
		{#if sortedFolders.length > 0}
			<h2 class="mb-2 text-sm font-medium text-muted-foreground">{m['files.folders']({})}</h2>
			<div class="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
				{#each entries as entry (entry.key)}
					{@const active = selected.has(entry.key)}
					{#if entry.kind === 'folder'}
						<div
							data-item={entry.key}
							class="group flex items-center gap-3 rounded-lg border py-1.5 pr-1 pl-3 text-sm font-medium transition-colors {active
								? 'border-primary/40 bg-primary/10'
								: 'bg-card'}"
						>
							{@render itemCheckbox(entry, active)}
							<FolderIcon class="size-5 shrink-0 fill-current text-muted-foreground" />
							<button
								type="button"
								class="line-clamp-2 min-w-0 flex-1 cursor-pointer text-left break-words hover:underline sm:truncate"
								title={entry.name}
								onclick={() => open(entry)}
							>
								{entry.name}
							</button>
							{@render moreButton(entry)}
						</div>
					{/if}
				{/each}
			</div>
		{/if}
		{#if files.length > 0}
			{#if sortedFolders.length > 0}
				<h2 class="mb-2 text-sm font-medium text-muted-foreground">{m['files.files']({})}</h2>
			{/if}
			<div class="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
				{#each files as file (file.id)}
					{@const entry = fileEntry(file)}
					{@const Icon = iconOf(file)}
					{@const active = selected.has(entry.key)}
					<div
						data-item={entry.key}
						class="group relative flex flex-col overflow-hidden rounded-lg border text-left transition-colors {active
							? 'border-primary/40 bg-primary/10'
							: 'bg-card'}"
					>
						<span
							class="order-2 flex items-start gap-2 pt-1.5 pr-1 pl-3 sm:order-1 sm:items-center sm:pb-1.5"
						>
							{@render itemCheckbox(entry, active)}
							<Icon class="mt-0.5 size-4 shrink-0 text-muted-foreground sm:mt-0" />
							<button
								type="button"
								class="line-clamp-2 min-w-0 flex-1 cursor-pointer text-left text-sm font-medium break-words hover:underline sm:truncate"
								title={file.name}
								onclick={() => open(entry)}
							>
								{file.name}
							</button>
							{#if file.share_token}
								<span title={m['files.shared']({})}>
									<Link2 class="size-4 shrink-0 text-primary" />
								</span>
							{/if}
							{@render moreButton(entry)}
						</span>
						<span
							class="relative order-1 flex aspect-square items-center justify-center overflow-hidden bg-muted/60 sm:order-2 sm:mx-2 sm:mb-2 sm:aspect-[4/3] sm:rounded-md"
						>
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
						<span class="order-3 truncate px-3 pb-2 text-xs text-muted-foreground">
							{formatBytes(file.size)} · {formatDate(file.created_at)}
						</span>
					</div>
				{/each}
			</div>
		{/if}
	{:else}
		<div class="overflow-hidden rounded-lg border bg-card">
			<div
				class="hidden grid-cols-[1.25rem_1fr_8rem_6rem_2.5rem] items-center gap-3 border-b px-4 py-2 text-xs font-medium text-muted-foreground sm:grid"
			>
				<input
					type="checkbox"
					class="size-4 accent-primary"
					aria-label={m['files.select_all']({})}
					checked={entries.length > 0 && selected.size === entries.length}
					indeterminate={selected.size > 0 && selected.size < entries.length}
					onchange={toggleAll}
				/>
				<SortHeader label={m['files.name']({})} field="name" {order} onSort={setSortOrder} />
				<SortHeader
					label={m['files.modified']({})}
					field="created_at"
					{order}
					onSort={setSortOrder}
					descFirst
				/>
				<SortHeader
					label={m['files.size']({})}
					field="size"
					{order}
					onSort={setSortOrder}
					descFirst
				/>
				<span></span>
			</div>
			<ul class="divide-y">
				{#each entries as entry (entry.key)}
					{@const active = selected.has(entry.key)}
					<li>
						<div
							data-item={entry.key}
							class="grid grid-cols-[1.25rem_1fr_2.5rem] items-center gap-3 px-4 py-1.5 text-sm sm:grid-cols-[1.25rem_1fr_8rem_6rem_2.5rem] {active
								? 'bg-primary/10'
								: ''}"
						>
							{@render itemCheckbox(entry, active)}
							<span class="flex min-w-0 items-center gap-3">
								<span
									class="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded bg-muted"
								>
									{#if entry.kind === 'folder'}
										<FolderIcon class="size-5 fill-current text-muted-foreground" />
									{:else if thumbnailOf(entry.file)}
										<img
											src={thumbnailOf(entry.file)}
											alt=""
											loading="lazy"
											draggable="false"
											class="size-full object-cover"
										/>
									{:else}
										{@const Icon = iconOf(entry.file)}
										<Icon class="size-5 text-muted-foreground" />
									{/if}
								</span>
								<span class="min-w-0">
									<span class="flex items-center gap-1.5">
										<button
											type="button"
											class="cursor-pointer truncate font-medium hover:underline"
											onclick={() => open(entry)}
										>
											{entry.name}
										</button>
										{#if entry.kind === 'file' && entry.file.share_token}
											<span title={m['files.shared']({})}>
												<Link2 class="size-3.5 shrink-0 text-primary" />
											</span>
										{/if}
									</span>
									<span class="block text-xs text-muted-foreground sm:hidden">
										{entry.kind === 'folder'
											? formatDate(entry.folder.created_at)
											: `${formatBytes(entry.file.size)} · ${formatDate(entry.file.created_at)}`}
									</span>
								</span>
							</span>
							<span class="hidden text-muted-foreground sm:block">
								{formatDate(
									entry.kind === 'folder' ? entry.folder.created_at : entry.file.created_at
								)}
							</span>
							<span class="hidden text-muted-foreground sm:block">
								{entry.kind === 'folder' ? '—' : formatBytes(entry.file.size)}
							</span>
							{@render moreButton(entry)}
						</div>
					</li>
				{/each}
			</ul>
		</div>
	{/if}

	{#if hasMore && !loading}
		<!-- Re-created as the list grows, so it fires again if it is still on screen. -->
		{#key files.length}
			<div class="flex justify-center py-6" use:loadOnView>
				{#if loadingMore}
					<span class="text-sm text-muted-foreground">{m['files.loading']({})}</span>
				{/if}
			</div>
		{/key}
	{/if}
</div>

<ContextMenu bind:menu />

<MoveDialog
	bind:open={moving}
	from={folderId}
	anywhere={searching}
	movingFolderIds={idsOf(acting).folderIds}
	count={acting.length}
	onMove={moveActing}
/>

<Dialog.Root open={naming !== null} onOpenChange={(open) => !open && (naming = null)}>
	<Dialog.Portal>
		<Dialog.Overlay class="fixed inset-0 z-50 bg-black/50" />
		<Dialog.Content
			class="fixed top-1/2 left-1/2 z-50 w-[calc(100vw-2rem)] max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-lg border bg-background p-6 shadow-xl outline-none"
			onOpenAutoFocus={(event) => event.preventDefault()}
		>
			{#if naming}
				<Dialog.Title class="mb-4 text-lg font-semibold">
					{naming.entry === null ? m['files.new_folder']({}) : m['files.rename']({})}
				</Dialog.Title>
				<form onsubmit={submitName}>
					<input
						bind:this={nameInput}
						bind:value={naming.value}
						class="h-10 w-full rounded-md border bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
						aria-label={m['files.name']({})}
						maxlength="255"
						required
					/>
					<div class="mt-6 flex justify-end gap-2">
						<Button type="button" variant="ghost" onclick={() => (naming = null)}>
							{m['files.cancel']({})}
						</Button>
						<Button type="submit" disabled={saving || !naming.value.trim()}>
							{naming.entry === null ? m['files.create']({}) : m['files.save']({})}
						</Button>
					</div>
				</form>
			{/if}
		</Dialog.Content>
	</Dialog.Portal>
</Dialog.Root>

<Dialog.Root open={confirmingDelete} onOpenChange={(open) => (confirmingDelete = open)}>
	<Dialog.Portal>
		<Dialog.Overlay class="fixed inset-0 z-50 bg-black/50" />
		<Dialog.Content
			class="fixed top-1/2 left-1/2 z-50 w-[calc(100vw-2rem)] max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-lg border bg-background p-6 shadow-xl outline-none"
		>
			<Dialog.Title class="text-lg font-semibold">{m['files.delete_title']({})}</Dialog.Title>
			<Dialog.Description class="mt-2 text-sm text-muted-foreground">
				{m['files.delete_description']({ count: acting.length })}
			</Dialog.Description>
			<div class="mt-6 flex justify-end gap-2">
				<Button variant="ghost" onclick={() => (confirmingDelete = false)}>
					{m['files.cancel']({})}
				</Button>
				<Button variant="destructive" onclick={removeActing}>{m['files.delete']({})}</Button>
			</div>
		</Dialog.Content>
	</Dialog.Portal>
</Dialog.Root>

<Dialog.Root open={conflict !== null} onOpenChange={(open) => !open && answerConflict(null)}>
	<Dialog.Portal>
		<Dialog.Overlay class="fixed inset-0 z-50 bg-black/50" />
		<Dialog.Content
			class="fixed top-1/2 left-1/2 z-50 w-[calc(100vw-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-lg border bg-background p-6 shadow-xl outline-none"
		>
			{#if conflict}
				{@const names = conflict.names}
				<Dialog.Close
					class="absolute top-4 right-4 rounded-sm text-muted-foreground hover:text-foreground"
					aria-label={m['files.cancel']({})}
				>
					<X class="size-4" />
				</Dialog.Close>
				<Dialog.Title class="text-lg font-semibold">
					{m['files.conflict_title']({ count: names.length })}
				</Dialog.Title>
				<Dialog.Description class="mt-2 text-sm text-muted-foreground">
					{m['files.conflict_description']({ count: names.length })}
				</Dialog.Description>
				<ul class="mt-3 max-h-48 overflow-y-auto rounded-md border bg-muted/40 px-3 py-2 text-sm">
					{#each showAllConflicts ? names : names.slice(0, 20) as name, index (index)}
						<li class="truncate" title={name}>{name}</li>
					{/each}
					{#if !showAllConflicts && names.length > 20}
						<li>
							<button
								class="text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
								onclick={() => (showAllConflicts = true)}
							>
								{m['files.conflict_more']({ count: names.length - 20 })}
							</button>
						</li>
					{/if}
				</ul>
				<div class="mt-5 grid grid-cols-3 gap-2">
					<Button onclick={() => answerConflict('replace')}>
						{m['files.conflict_replace']({})}
					</Button>
					<Button variant="outline" onclick={() => answerConflict('keep_both')}>
						{m['files.conflict_keep_both']({})}
					</Button>
					<Button variant="outline" onclick={() => answerConflict('skip')}>
						{m['files.conflict_skip']({})}
					</Button>
				</div>
			{/if}
		</Dialog.Content>
	</Dialog.Portal>
</Dialog.Root>

{#if preparing > 0 && !conflict}
	<div
		class="fixed bottom-24 left-1/2 z-[56] flex -translate-x-1/2 items-center gap-2 rounded-full border bg-background px-4 py-2 text-sm shadow-lg {selecting
			? ''
			: 'sm:bottom-6'}"
		role="status"
	>
		<LoaderCircle class="size-4 animate-spin text-muted-foreground" />
		{m['files.preparing']({})}
	</div>
{/if}

{#if pending.length > 0}
	<div
		class="fixed right-5 bottom-24 z-[55] w-80 max-w-[calc(100vw-2rem)] overflow-hidden rounded-lg border bg-background shadow-xl sm:right-6 sm:bottom-4"
		role="status"
	>
		<div class="flex items-center justify-between gap-2 border-b bg-muted/50 px-4 py-2.5">
			<p class="text-sm font-medium">
				{running > 0
					? m['files.uploading']({ done: pending.length - running, count: pending.length })
					: failed > 0
						? m['files.upload_failed']({ count: failed })
						: m['files.uploaded']({})}
			</p>
			<div class="flex items-center gap-1">
				{#if failed > 0}
					<button
						class="rounded p-1 hover:bg-accent {showFailed
							? 'bg-destructive/10 text-destructive'
							: 'text-muted-foreground hover:text-foreground'}"
						aria-label={m['files.show_failed']({})}
						title={m['files.show_failed']({})}
						aria-pressed={showFailed}
						onclick={() => (onlyFailed = !onlyFailed)}
					>
						<ListFilter class="size-4" />
					</button>
					<button
						class="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
						aria-label={m['files.retry_failed']({})}
						title={m['files.retry_failed']({})}
						onclick={retryFailed}
					>
						<RotateCw class="size-4" />
					</button>
				{/if}
				{#if running === 0}
					<button
						class="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
						aria-label={m['files.close']({})}
						onclick={closeUploads}
					>
						<X class="size-4" />
					</button>
				{/if}
			</div>
		</div>
		<ul class="max-h-60 divide-y overflow-y-auto">
			{#each shownUploads as item (item.key)}
				<li class="flex items-center gap-3 px-4 py-2 text-sm">
					<span class="min-w-0 flex-1">
						<span class="block truncate">{item.name}</span>
						{#if item.error}
							<span class="block truncate text-xs text-destructive">{item.error}</span>
						{:else if !item.done}
							<span class="mt-1 block">{@render progressBar(item.percent)}</span>
						{/if}
					</span>
					{#if item.done}
						<CheckCircle2 class="size-5 shrink-0 text-emerald-600" />
					{:else if item.error}
						<button
							class="-mr-1 shrink-0 rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
							aria-label={m['files.retry_upload']({})}
							title={m['files.retry_upload']({})}
							onclick={() => retryUpload(item)}
						>
							<RotateCw class="size-4" />
						</button>
					{:else}
						<span class="w-9 shrink-0 text-right text-xs text-muted-foreground">
							{item.percent}%
						</span>
					{/if}
				</li>
			{/each}
		</ul>
	</div>
{/if}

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
			onkeydown={(event) => event.key !== 'Escape' && event.stopPropagation()}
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

<SelectionBar
	count={selected.size}
	total={entries.length}
	onToggleAll={toggleAll}
	onClear={() => selected.clear()}
>
	<SelectionBarAction
		label={m['files.download']({})}
		icon={Download}
		disabled={zipProgress?.status === 'running'}
		onclick={() => downloadEntries(selectedEntries)}
	/>
	<SelectionBarAction
		label={m['files.move']({})}
		icon={FolderInput}
		onclick={actOn(selectedEntries, () => (moving = true))}
	/>
	<SelectionBarAction
		label={m['files.delete']({})}
		icon={Trash2}
		danger
		onclick={actOn(selectedEntries, () => (confirmingDelete = true))}
	/>
	<SelectionBarAction
		label={m['files.more_actions']({})}
		icon={MoreVertical}
		onclick={(event: MouseEvent) => {
			const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
			menu = { x: rect.left, y: rect.top - 8, entries: itemMenu(selectedEntries) };
		}}
	/>
</SelectionBar>

{#if notice}
	<div
		class="fixed left-1/2 z-[60] max-w-[calc(100vw-2rem)] -translate-x-1/2 rounded-full bg-foreground px-4 py-2 text-sm text-background shadow-lg {selecting
			? 'bottom-24'
			: 'bottom-6'}"
		role="status"
	>
		{notice}
	</div>
{/if}
