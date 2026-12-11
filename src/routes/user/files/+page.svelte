<script lang="ts">
	import FileInfoDialog from '#lib/components/app/file-info-dialog.svelte';
	import SubMenu from '#lib/components/app/sub-menu.svelte';
	import ShareDialog, { type ShareTarget } from '#lib/components/app/share-dialog.svelte';
	import PageTitle from '#lib/components/app/page-title.svelte';
	import ScrollToTop from '#lib/components/app/scroll-to-top.svelte';
	import ViewToggle, { type View } from '#lib/components/app/view-toggle.svelte';
	import { onDestroy, onMount, tick, untrack } from 'svelte';
	import { goto, replaceState } from '$app/navigation';
	import { page } from '$app/state';
	import { Selection } from '#lib/selection.svelte.js';
	import { Dialog, DropdownMenu } from 'bits-ui';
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
	import ConnectionsDialog from '#lib/components/app/connections-dialog.svelte';
	import { driveTransfer } from '#lib/stores/drive-transfer.svelte.js';
	import { openSettings } from '#lib/components/app/settings-dialog/index.js';
	import { SelectionBar, SelectionBarAction } from '#lib/components/app/selection-bar/index.js';
	import { DataTable, type Column } from '#lib/components/app/data-table/index.js';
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
		BookOpen,
		Cable,
		Check,
		CheckCircle2,
		ChevronDown,
		ChevronRight,
		Minus,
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
		Info,
		Link2,
		Link2Off,
		Share2,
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
	import { groupExtensions, type ExtensionGroup } from '#lib/file-types.js';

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
	// File extension filter; like a search, it looks in every folder.
	let selectedExts = $state<string[]>([]);
	const ext = $derived(selectedExts.join(','));
	let extensions = $state<string[]>([]);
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
	let uploadsCollapsed = $state(false);
	let exportsCollapsed = $state(false);
	const selected = new Selection<string>();
	let view = $state<View>('grid');
	// Empty means the API's default order, newest first.
	let order = $state<FileOrder | ''>('');
	let notice = $state('');
	let noticeTimer: ReturnType<typeof setTimeout> | undefined;
	let error = $state('');
	let exports = $state<(TaskProgress & { name: string })[]>([]);
	let previewing = $state<StoredFile | null>(null);
	let confirmDeleteButton = $state<HTMLButtonElement | null>(null);
	let previewText = $state<string | null>(null);
	const watchers: Record<string, () => void> = {};
	const uploadControllers: Record<string, AbortController> = {};
	const EXPORT_KEY = 'files.exports';
	type SavedExport = { id: string; at: number; name?: string };
	let fileInput: HTMLInputElement;
	let folderInput: HTMLInputElement;

	let menu = $state<MenuState | null>(null);
	let naming = $state<{ entry: Entry | null; value: string } | null>(null);
	let nameInput = $state<HTMLInputElement>();
	let saving = $state(false);
	let moving = $state(false);
	let confirmingDelete = $state(false);
	let deleting = $state(false);
	// Items the open menu or dialog acts on: the selection, or one item from its menu.
	let acting = $state<Entry[]>([]);

	const folderId = $derived.by(() => {
		const value = Number(page.url.searchParams.get('folder'));
		return Number.isInteger(value) && value > 0 ? value : null;
	});
	const searching = $derived(query.trim() !== '' || ext !== '');

	function fileEntry(file: StoredFile): Entry {
		return { kind: 'file', key: `f${file.id}`, id: file.id, name: file.name, file };
	}

	const sortedFolders = $derived.by(() => {
		const byName = (a: Folder, b: Folder) =>
			a.name.localeCompare(b.name, getLocale(), { numeric: true, sensitivity: 'base' });
		const list = [...folders];
		if (order === '-name') return list.sort((a, b) => byName(b, a));
		if (order === 'created_at') return list.sort((a, b) => a.id - b.id);
		if (order === '-created_at' || order === '') return list.sort((a, b) => b.id - a.id);
		if (order === 'size') return list.sort((a, b) => (a.size ?? 0) - (b.size ?? 0));
		if (order === '-size') return list.sort((a, b) => (b.size ?? 0) - (a.size ?? 0));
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
	const exportsRunning = $derived(exports.filter((item) => item.status === 'running').length);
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
				fileService.list(1, pageSize, order, query, folderId, ext),
				listFolders()
			]);
			if (id !== loadId) return;
			files = list.items;
			folders = dirs;
			count = list.count;
			usedBytes = list.used_bytes;
			extensions = list.extensions;
			quotaBytes = list.quota_bytes;
		} catch (err) {
			if (id === loadId) error = message(err);
		} finally {
			if (id === loadId) loading = false;
		}
	}

	let refreshTimer: ReturnType<typeof setTimeout> | undefined;
	let refreshId = 0;

	/** Re-fetches what is on screen after a change, keeping how many files were loaded. */
	function refresh() {
		clearTimeout(refreshTimer);
		refreshTimer = setTimeout(async () => {
			const id = loadId;
			const run = ++refreshId;
			try {
				const size = Math.max(1, Math.ceil(files.length / pageSize)) * pageSize;
				const [list, dirs] = await Promise.all([
					fileService.list(1, size, order, query, folderId, ext),
					listFolders()
				]);
				if (id !== loadId || run !== refreshId) return;
				files = list.items;
				folders = dirs;
				count = list.count;
				usedBytes = list.used_bytes;
				extensions = list.extensions;
				quotaBytes = list.quota_bytes;
				const keys = new Set([
					...dirs.map((d) => `d${d.id}`),
					...list.items.map((f) => `f${f.id}`)
				]);
				for (const key of selected) if (!keys.has(key)) selected.delete(key);
			} catch (err) {
				if (id === loadId) error = message(err);
			}
		}, 200);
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

	// `?highlight=<file id>` (from file info) scrolls to that file, loading more until it shows, and
	// flashes it once.
	const highlightId = $derived(Number(page.url.searchParams.get('highlight')) || null);

	$effect(() => {
		const id = highlightId;
		if (!id || loading || loadingMore) return;
		const row = document.querySelector<HTMLElement>(`[data-item="f${id}"]`);
		if (!row && hasMore && files.length > 0) {
			loadMore();
			return;
		}
		const url = new URL(page.url.href);
		url.searchParams.delete('highlight');
		replaceState(url, page.state);
		if (!row) return;
		row.scrollIntoView({ block: 'center', behavior: 'smooth' });
		row.animate(
			[
				{
					backgroundColor: 'color-mix(in oklab, var(--primary) 25%, transparent)',
					boxShadow: '0 0 0 2px var(--primary)'
				},
				{}
			],
			{ duration: 1400, delay: 300, easing: 'ease-out', fill: 'backwards' }
		);
	});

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
				folderId,
				ext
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

	function listFolders() {
		return ext ? Promise.resolve([]) : folderService.list(folderId, query);
	}

	function toggleExtensions(values: string[], on: boolean) {
		const rest = selectedExts.filter((value) => !values.includes(value));
		selectedExts = on ? [...rest, ...values] : rest;
		load();
	}

	function clearExtensions() {
		if (!selectedExts.length) return;
		selectedExts = [];
		load();
	}

	const groupLabels: Record<ExtensionGroup, () => string> = {
		documents: () => m['media.documents']({}),
		photos: () => m['media.photos']({}),
		music: () => m['media.music']({}),
		videos: () => m['media.videos']({}),
		other: () => m['files.other_types']({})
	};

	function clearSearch() {
		clearTimeout(searchTimer);
		query = '';
		load();
	}

	function watchExport(taskId: string, name: string) {
		exports = [
			...exports,
			{ task_id: taskId, name, percent: 0, status: 'running', message: '', result: null }
		];
		subscribeExport(taskId);
	}

	function subscribeExport(taskId: string) {
		watchers[taskId]?.();
		watchers[taskId] = fileService.watchTask(taskId, (progress) => {
			exports = exports.map((item) =>
				item.task_id === taskId ? { ...progress, name: progress.result?.name ?? item.name } : item
			);
		});
	}

	/** Exports started in this browser within the hour the server keeps their status. */
	function savedExports(): SavedExport[] {
		try {
			const list = JSON.parse(localStorage.getItem(EXPORT_KEY) ?? '[]');
			if (!Array.isArray(list)) return [];
			return list.filter((item) => item?.id && Date.now() - item.at < 60 * 60 * 1000);
		} catch {
			return [];
		}
	}

	/** Restores saved exports with one request, then follows only those still running. */
	async function resumeExports() {
		const saved = savedExports();
		remember(EXPORT_KEY, JSON.stringify(saved));
		if (saved.length === 0) return;
		exports = saved.map((item) => ({
			task_id: item.id,
			name: item.name ?? '',
			percent: 0,
			status: 'running',
			message: '',
			result: null
		}));
		const latest = await fileService.taskStatuses(saved.map((item) => item.id)).catch(() => []);
		exports = exports.map((item) => {
			const progress = latest.find((entry) => entry.task_id === item.task_id);
			return progress ? { ...progress, name: progress.result?.name ?? item.name } : item;
		});
		for (const item of exports) {
			if (item.status === 'running') subscribeExport(item.task_id);
		}
	}

	async function cancelExport(taskId: string) {
		try {
			await fileService.deleteExport(taskId);
			subscribeExport(taskId);
		} catch (err) {
			error = message(err);
		}
	}

	function closeExport(taskId: string) {
		// A closed zip is no longer needed, so it is deleted instead of waiting for the cleanup.
		if (exports.find((item) => item.task_id === taskId)?.status === 'completed') {
			fileService.deleteExport(taskId).catch(() => {});
		}
		watchers[taskId]?.();
		delete watchers[taskId];
		exports = exports.filter((item) => item.task_id !== taskId);
		remember(EXPORT_KEY, JSON.stringify(savedExports().filter((item) => item.id !== taskId)));
	}

	function closeExports() {
		for (const item of exports) closeExport(item.task_id);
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

	const setSortOrder = (next: string) => setOrder(next as FileOrder | '');

	const columns: Column<Entry>[] = [
		{ label: m['files.name']({}), sort: 'name', width: 'minmax(0,1fr)', cell: nameCell },
		{
			label: m['files.modified']({}),
			sort: 'created_at',
			descFirst: true,
			width: '8rem',
			mobile: 'hidden',
			cell: createdCell
		},
		{
			label: m['files.size']({}),
			sort: 'size',
			descFirst: true,
			width: '6rem',
			mobile: 'hidden',
			cell: sizeCell
		},
		{ width: '2rem', mobile: 'end', cell: moreButton }
	];

	function setOrder(next: FileOrder | '') {
		order = next;
		remember('files.order', next);
		load();
	}

	function folderHref(id: number | null) {
		return id === null ? '/user/files' : `/user/files?folder=${id}`;
	}

	function open(entry: Entry) {
		if (entry.kind === 'folder') goto(folderHref(entry.id));
		else openPreview(entry.file);
	}

	// Menus

	/** Delete removes the selection and F2 renames a single selected item. */
	function onShortcut(event: KeyboardEvent) {
		if (selected.size === 0 || event.metaKey || event.ctrlKey || event.altKey) return;
		const target = event.target as HTMLElement;
		const typing =
			target.isContentEditable ||
			target instanceof HTMLTextAreaElement ||
			target instanceof HTMLSelectElement ||
			(target instanceof HTMLInputElement && !['checkbox', 'radio'].includes(target.type));
		if (typing || document.querySelector('[role="dialog"], [role="menu"]')) return;
		if (event.key === 'Delete' || event.key === 'Backspace') {
			event.preventDefault();
			actOn(selectedEntries, () => (confirmingDelete = true))();
		} else if (event.key === 'F2' && selectedEntries.length === 1) {
			event.preventDefault();
			startRename(selectedEntries[0]);
		}
	}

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
		const share: MenuEntry = {
			label: m['files.share']({}),
			icon: Share2,
			onSelect: () => startSharing(entry)
		};
		const stop: MenuEntry[] = (entry.kind === 'folder' ? entry.folder : entry.file).share_token
			? [
					{
						label: m['files.stop_sharing']({}),
						icon: Link2Off,
						onSelect: () => stopSharing(entry)
					}
				]
			: [];
		if (entry.kind === 'folder') {
			return [openItem, share, ...stop, 'separator', download, rename, move, 'separator', remove];
		}
		const file = entry.file;
		const info: MenuEntry = {
			label: m['files.info']({}),
			icon: Info,
			onSelect: () => (showingInfo = file)
		};
		return [
			openItem,
			info,
			share,
			...stop,
			download,
			'separator',
			rename,
			move,
			'separator',
			remove
		];
	}

	// The selection bar already shows download, move and delete, so its menu only holds the rest.
	const selectionExtras = $derived.by(() => {
		const shown: string[] = [m['files.download']({}), m['files.move']({}), m['files.delete']({})];
		const extras: MenuEntry[] = [];
		for (const entry of itemMenu(selectedEntries)) {
			if (entry === 'separator') {
				if (extras.length && extras.at(-1) !== 'separator') extras.push(entry);
			} else if (!shown.includes(entry.label)) extras.push(entry);
		}
		if (extras.at(-1) === 'separator') extras.pop();
		return extras;
	});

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
				await folderService.create(name, folderId);
				showNotice(m['files.folder_created']({}));
			} else if (entry.kind === 'folder') {
				await folderService.rename(entry.id, name);
				showNotice(m['files.renamed']({}));
			} else {
				await fileService.rename(entry.id, name);
				showNotice(m['files.renamed']({}));
			}
			naming = null;
			refresh();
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

	let sharing = $state<ShareTarget | null>(null);
	let showingInfo = $state<StoredFile | null>(null);

	function startSharing(entry: Entry) {
		sharing =
			entry.kind === 'folder'
				? { kind: 'folder', id: entry.id, name: entry.name, token: entry.folder.share_token }
				: { kind: 'file', id: entry.file.id, name: entry.file.name, token: entry.file.share_token };
	}

	async function stopSharing(entry: Entry) {
		error = '';
		const target: ShareTarget =
			entry.kind === 'folder'
				? { kind: 'folder', id: entry.id, name: entry.name }
				: { kind: 'file', id: entry.file.id, name: entry.file.name };
		try {
			await (entry.kind === 'folder' ? folderService : fileService).unshare(target.id);
			shareChanged(target, undefined);
		} catch (err) {
			error = message(err);
		}
	}

	function shareChanged(target: ShareTarget, token: string | undefined) {
		if (target.kind === 'file') patchFile(target.id, { share_token: token });
		else
			folders = folders.map((folder) =>
				folder.id === target.id ? { ...folder, share_token: token } : folder
			);
		if (!token) showNotice(m['files.sharing_stopped']({}));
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
			for (const entry of acting) selected.delete(entry.key);
			refresh();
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
							if (parent === folderId) refresh();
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
		const controller = new AbortController();
		uploadControllers[key] = controller;
		try {
			const stored = await fileService.upload(
				file,
				(percent) => update({ percent }),
				target,
				policy,
				controller.signal
			);
			update({ percent: 100, done: true, name: stored.name });
			refresh();
		} catch (err) {
			if (!controller.signal.aborted) update({ error: message(err) });
		} finally {
			delete uploadControllers[key];
		}
	}

	/** Stops an upload and drops it from the list; storage keeps nothing from it. */
	function cancelUpload(key: string) {
		uploadControllers[key]?.abort();
		pending = pending.filter((item) => item.key !== key);
	}

	function cancelUploads() {
		for (const item of pending.filter((entry) => !entry.done && !entry.error)) {
			cancelUpload(item.key);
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
		try {
			const { task_id: taskId, name } = await fileService.exportZip(fileIds, folderIds);
			remember(
				EXPORT_KEY,
				JSON.stringify([...savedExports(), { id: taskId, at: Date.now(), name }])
			);
			watchExport(taskId, name);
		} catch (err) {
			error = message(err);
		}
	}

	async function removeActing() {
		error = '';
		const targets = acting;
		deleting = true;
		const results = await Promise.allSettled(
			targets.map((entry) =>
				entry.kind === 'folder' ? folderService.remove(entry.id) : fileService.remove(entry.id)
			)
		);
		deleting = false;
		confirmingDelete = false;
		const removed = new Set(
			targets.filter((_, index) => results[index].status === 'fulfilled').map((e) => e.key)
		);
		const failed = results.find((result) => result.status === 'rejected');
		for (const key of removed) selected.delete(key);
		refresh();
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

	let mounted = false;
	$effect(() => {
		const id = folderId;
		if (!mounted) return;
		untrack(() => {
			clearTimeout(searchTimer);
			query = '';
			selectedExts = [];
			load();
			loadPath(id);
		});
	});

	let connectionsOpen = $state(false);

	// Show files a Drive transfer copied in once it finishes.
	let transferStatus = driveTransfer.progress?.status;
	$effect(() => {
		const status = driveTransfer.progress?.status;
		if (transferStatus === 'running' && status === 'completed') untrack(() => load());
		transferStatus = status;
	});

	onMount(() => {
		try {
			if (localStorage.getItem('files.view') === 'list') view = 'list';
			const saved = localStorage.getItem('files.order') as FileOrder | null;
			if (saved && /^-?(created_at|name|size)$/.test(saved)) order = saved;
		} catch {
			// storage unavailable
		}
		mounted = true;
		load();
		loadPath(folderId);
		resumeExports();
	});
	onDestroy(() => {
		for (const stop of Object.values(watchers)) stop();
		clearTimeout(noticeTimer);
		clearTimeout(searchTimer);
	});
</script>

<PageTitle parts={[path.at(-1)?.name, m['files.title']({})]} />

<!-- Stop the browser from opening files dropped outside the list. -->
<svelte:window
	onkeydown={onShortcut}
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
		onclick={(event) =>
			selected.toggle(
				entry.key,
				entries.map((item) => item.key),
				event.shiftKey
			)}
	/>
{/snippet}

{#snippet nameCell(entry: Entry)}
	<button
		type="button"
		class="group flex w-full min-w-0 cursor-pointer items-center gap-3 text-left"
		onclick={() => open(entry)}
	>
		<span
			class="flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-muted"
		>
			{#if entry.kind === 'folder'}
				<FolderIcon class="size-4 text-muted-foreground" />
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
				<Icon class="size-4 text-muted-foreground" />
			{/if}
		</span>
		<span class="min-w-0">
			<span class="flex items-center gap-1.5">
				<span class="truncate font-medium group-hover:underline">{entry.name}</span>
				{#if (entry.kind === 'file' ? entry.file : entry.folder).share_token}
					<span title={m['files.shared']({})}>
						<Link2 class="size-3.5 shrink-0 text-primary" />
					</span>
				{/if}
			</span>
			<span class="dt-narrow-only block text-xs text-muted-foreground">
				{entry.kind === 'folder'
					? `${formatBytes(entry.folder.size ?? 0)} · ${formatDate(entry.folder.created_at)}`
					: `${formatBytes(entry.file.size)} · ${formatDate(entry.file.created_at)}`}
			</span>
		</span>
	</button>
{/snippet}

{#snippet createdCell(entry: Entry)}
	<span class="text-muted-foreground">
		{formatDate(entry.kind === 'folder' ? entry.folder.created_at : entry.file.created_at)}
	</span>
{/snippet}

{#snippet sizeCell(entry: Entry)}
	<span class="text-muted-foreground">
		{formatBytes(entry.kind === 'folder' ? (entry.folder.size ?? 0) : entry.file.size)}
	</span>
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
		<div class="flex items-center gap-2">
			<Button
				variant="outline"
				class="rounded-full px-4"
				aria-label={m['settings.connections']({})}
				onclick={() => (connectionsOpen = true)}
			>
				<Cable class="size-4" />
				<span class="hidden sm:inline">{m['settings.connections']({})}</span>
			</Button>
			<Button
				class="rounded-full px-5 shadow-sm"
				onclick={(event: MouseEvent) =>
					openMenuBelow(event.currentTarget as HTMLElement, newMenu())}
			>
				<Plus class="size-4" />
				{m['files.new']({})}
			</Button>
		</div>
	</div>

	{#if locked}
		<div
			class="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 p-4 text-sm"
		>
			<p class="flex min-w-0 flex-1 basis-64 items-center gap-2">
				<MailWarning class="size-5 shrink-0 text-amber-500" />
				{m['files.locked']({})}
			</p>
			<Button size="sm" onclick={() => openSettings('profile')}>{m['files.verify_now']({})}</Button>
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
		{#if extensions.length > 0 || ext}
			<DropdownMenu.Root>
				<DropdownMenu.Trigger
					class="flex h-9 shrink-0 items-center gap-1.5 rounded-md border px-3 text-sm transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none {ext
						? 'border-primary/60 bg-primary/10 font-medium'
						: ''}"
					aria-label={m['files.type_filter']({})}
				>
					{selectedExts.length === 0
						? m['files.all_types']({})
						: selectedExts.length === 1
							? `.${selectedExts[0]}`
							: m['files.types_selected']({ count: selectedExts.length })}
					<ChevronDown class="size-3.5 text-muted-foreground" />
				</DropdownMenu.Trigger>
				<DropdownMenu.Content
					class="z-50 min-w-44 rounded-md border bg-popover p-1 text-popover-foreground shadow-md outline-none"
					sideOffset={5}
					align="end"
				>
					<DropdownMenu.Item
						class="flex items-center gap-2.5 rounded-sm px-2 py-1.5 text-sm outline-none select-none data-highlighted:bg-accent data-highlighted:text-accent-foreground"
						onSelect={clearExtensions}
					>
						<span class="flex-1">{m['files.all_types']({})}</span>
						{#if selectedExts.length === 0}<Check class="size-4" />{/if}
					</DropdownMenu.Item>
					<DropdownMenu.Separator class="-mx-1 my-1 h-px bg-border" />
					{#each groupExtensions( [...new Set( [...extensions, ...selectedExts] )] ) as [group, values] (group)}
						{@const picked = values.filter((value) => selectedExts.includes(value)).length}
						<SubMenu
							triggerClass="flex items-center gap-2.5 rounded-sm px-2 py-1.5 text-sm outline-none select-none data-highlighted:bg-accent data-highlighted:text-accent-foreground data-[state=open]:bg-accent"
							contentClass="z-50 min-w-40 rounded-md border bg-popover p-1 text-popover-foreground shadow-md outline-none"
						>
							{#snippet trigger()}
								<span class="flex-1">{groupLabels[group]()}</span>
								{#if picked}
									<span
										class="rounded-full bg-primary/15 px-1.5 text-xs font-medium text-primary tabular-nums"
									>
										{picked}
									</span>
								{/if}
								<ChevronRight class="size-4 text-muted-foreground" />
							{/snippet}
							<DropdownMenu.CheckboxItem
								class="flex items-center gap-2.5 rounded-sm px-2 py-1.5 text-sm font-medium outline-none select-none data-highlighted:bg-accent data-highlighted:text-accent-foreground"
								closeOnSelect={false}
								checked={picked === values.length}
								indeterminate={picked > 0 && picked < values.length}
								onCheckedChange={() => toggleExtensions(values, picked < values.length)}
							>
								{#snippet children({ checked, indeterminate })}
									<span
										class="flex size-4 items-center justify-center rounded-sm border {checked ||
										indeterminate
											? 'border-primary bg-primary text-primary-foreground'
											: ''}"
									>
										{#if checked}<Check class="size-3" />{:else if indeterminate}<Minus
												class="size-3"
											/>{/if}
									</span>
									{m['files.select_all']({})}
								{/snippet}
							</DropdownMenu.CheckboxItem>
							<DropdownMenu.Separator class="-mx-1 my-1 h-px bg-border" />
							{#each values as value (value)}
								<DropdownMenu.CheckboxItem
									class="flex items-center gap-2.5 rounded-sm px-2 py-1.5 text-sm outline-none select-none data-highlighted:bg-accent data-highlighted:text-accent-foreground"
									closeOnSelect={false}
									checked={selectedExts.includes(value)}
									onCheckedChange={(on) => toggleExtensions([value], on)}
								>
									{#snippet children({ checked })}
										<span
											class="flex size-4 items-center justify-center rounded-sm border {checked
												? 'border-primary bg-primary text-primary-foreground'
												: ''}"
										>
											{#if checked}<Check class="size-3" />{/if}
										</span>
										.{value}
									{/snippet}
								</DropdownMenu.CheckboxItem>
							{/each}
						</SubMenu>
					{/each}
				</DropdownMenu.Content>
			</DropdownMenu.Root>
		{/if}
		<ViewToggle {view} onSelect={setView} />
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

	{#if loading && entries.length === 0}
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
					{m['files.no_results']({
						query: query.trim() || selectedExts.map((value) => `.${value}`).join(', ')
					})}
				{:else if folderId !== null}
					{m['files.folder_empty']({})}
				{:else}
					{m['files.empty']({})}
				{/if}
			</p>
		</div>
	{:else}
		<!-- Keeps the current items while reloading; dims them only if it takes a moment. -->
		<div
			class={['transition-opacity', loading && 'pointer-events-none opacity-60 delay-150']}
			aria-busy={loading}
		>
			{#if view === 'grid'}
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
									<FolderIcon class="size-4 shrink-0 text-muted-foreground" />
									<button
										type="button"
										class="min-w-0 flex-1 cursor-pointer text-left hover:underline"
										title={entry.name}
										onclick={() => open(entry)}
									>
										<!-- Safari ignores line-clamp on a button itself. -->
										<span class="line-clamp-2 break-words sm:line-clamp-1">{entry.name}</span>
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
									<span class="flex max-sm:hidden">{@render itemCheckbox(entry, active)}</span>
									<Icon class="size-4 shrink-0 text-muted-foreground max-sm:hidden" />
									<button
										type="button"
										class="min-w-0 flex-1 cursor-pointer text-left text-sm font-medium hover:underline"
										title={file.name}
										onclick={() => open(entry)}
									>
										<span class="line-clamp-2 break-words sm:line-clamp-1">{file.name}</span>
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
									<button
										type="button"
										class="absolute inset-0 cursor-pointer"
										aria-label={m['files.open']({})}
										onclick={() => open(entry)}
									></button>
									<!-- A wider label so the box is easy to tap. -->
									<label class="absolute top-0 left-0 z-10 flex cursor-pointer p-2.5 sm:hidden">
										<span class="flex rounded-md bg-background/80 p-1">
											{@render itemCheckbox(entry, active)}
										</span>
									</label>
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
				<DataTable
					items={entries}
					key={(entry) => entry.key}
					{columns}
					{order}
					onSort={setSortOrder}
					selection={selected}
					selectLabel={(entry) => m['files.select_item']({ name: entry.name })}
					dense
				/>
			{/if}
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

<Dialog.Root
	open={confirmingDelete}
	onOpenChange={(open) => {
		if (!deleting) confirmingDelete = open;
	}}
>
	<Dialog.Portal>
		<Dialog.Overlay class="fixed inset-0 z-50 bg-black/50" />
		<Dialog.Content
			class="fixed top-1/2 left-1/2 z-50 w-[calc(100vw-2rem)] max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-lg border bg-background p-6 shadow-xl outline-none"
			onOpenAutoFocus={(event) => {
				event.preventDefault();
				confirmDeleteButton?.focus();
			}}
		>
			<Dialog.Title class="text-lg font-semibold break-words">
				{acting.length === 1
					? m['files.delete_title']({ name: acting[0].name })
					: m['files.delete_many_title']({ count: acting.length })}
			</Dialog.Title>
			<Dialog.Description class="mt-2 text-sm text-muted-foreground">
				{acting.some((entry) => entry.kind === 'folder')
					? m['files.delete_folder_description']({})
					: m['files.delete_description']({})}
			</Dialog.Description>
			<div class="mt-6 flex justify-end gap-2">
				<Button variant="ghost" disabled={deleting} onclick={() => (confirmingDelete = false)}>
					{m['files.cancel']({})}
				</Button>
				<Button
					variant="destructive"
					bind:ref={confirmDeleteButton}
					disabled={deleting}
					onclick={removeActing}
				>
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
		class="fixed left-1/2 z-[56] mb-(--player-h) flex -translate-x-1/2 items-center gap-2 rounded-full border bg-background px-4 py-2 text-sm shadow-lg {selecting
			? 'bottom-24'
			: 'bottom-6'}"
		role="status"
	>
		<LoaderCircle class="size-4 animate-spin text-muted-foreground" />
		{m['files.preparing']({})}
	</div>
{/if}

{#if pending.length > 0 || exports.length > 0}
	<div
		class="fixed right-5 bottom-4 z-[55] mb-(--player-h) flex w-64 max-w-[calc(100vw-2rem)] flex-col gap-2 sm:right-6 sm:w-72 {selecting
			? 'max-sm:bottom-24'
			: ''}"
	>
		{#if exports.length > 0}
			<div class="overflow-hidden rounded-lg border bg-background shadow-xl" role="status">
				<div
					class="flex items-center gap-2 bg-muted/50 px-4 py-2.5 {exportsCollapsed
						? ''
						: 'border-b'}"
				>
					<p class="flex-1 truncate text-sm font-medium">
						{exportsRunning > 0
							? m['files.exporting']({
									done: exports.length - exportsRunning,
									count: exports.length
								})
							: m['files.exported']({})}
					</p>
					<button
						class="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
						aria-label={exportsCollapsed ? m['files.expand']({}) : m['files.collapse']({})}
						title={exportsCollapsed ? m['files.expand']({}) : m['files.collapse']({})}
						aria-expanded={!exportsCollapsed}
						onclick={() => (exportsCollapsed = !exportsCollapsed)}
					>
						<ChevronDown
							class="size-4 transition-transform {exportsCollapsed ? 'rotate-180' : ''}"
						/>
					</button>
					{#if exportsRunning === 0}
						<button
							class="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
							aria-label={m['files.close']({})}
							onclick={closeExports}
						>
							<X class="size-4" />
						</button>
					{/if}
				</div>
				{#if !exportsCollapsed}
					<ul class="max-h-60 divide-y overflow-y-auto">
						{#each exports as progress (progress.task_id)}
							<li class="flex items-center gap-3 px-4 py-2 text-sm">
								<span class="min-w-0 flex-1">
									<span class="block truncate" title={progress.name}>
										{progress.name || m['files.export_waiting']({})}
									</span>
									{#if progress.status === 'failed'}
										<span class="block truncate text-xs text-destructive">
											{progress.message}
										</span>
									{/if}
									{#if progress.status === 'running'}
										<span class="mt-1 block">{@render progressBar(progress.percent)}</span>
									{/if}
								</span>
								{#if progress.status === 'running'}
									<span class="w-9 shrink-0 text-right text-xs text-muted-foreground">
										{progress.percent}%
									</span>
								{/if}
								{#if progress.result?.download_url}
									<a
										class="shrink-0 rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
										href={progress.result.download_url}
										aria-label={m['files.download_zip']({})}
										title={m['files.download_zip']({})}
									>
										<Download class="size-4" />
									</a>
								{/if}
								<button
									class="-mr-1 shrink-0 rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
									aria-label={progress.status === 'running'
										? m['files.cancel_export']({})
										: m['files.close']({})}
									title={progress.status === 'running'
										? m['files.cancel_export']({})
										: m['files.close']({})}
									onclick={() =>
										progress.status === 'running'
											? cancelExport(progress.task_id)
											: closeExport(progress.task_id)}
								>
									<X class="size-4" />
								</button>
							</li>
						{/each}
					</ul>
				{/if}
			</div>
		{/if}
		{#if pending.length > 0}
			<div class="overflow-hidden rounded-lg border bg-background shadow-xl" role="status">
				<div
					class="flex items-center gap-2 bg-muted/50 px-4 py-2.5 {uploadsCollapsed
						? ''
						: 'border-b'}"
				>
					<p class="flex-1 truncate text-sm font-medium">
						{running > 0
							? m['files.uploading']({ done: pending.length - running, count: pending.length })
							: failed > 0
								? m['files.upload_failed']({ count: failed })
								: m['files.uploaded']({})}
					</p>
					<button
						class="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
						aria-label={uploadsCollapsed ? m['files.expand']({}) : m['files.collapse']({})}
						title={uploadsCollapsed ? m['files.expand']({}) : m['files.collapse']({})}
						aria-expanded={!uploadsCollapsed}
						onclick={() => (uploadsCollapsed = !uploadsCollapsed)}
					>
						<ChevronDown
							class="size-4 transition-transform {uploadsCollapsed ? 'rotate-180' : ''}"
						/>
					</button>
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
						{:else}
							<button
								class="rounded px-1.5 py-1 text-xs font-medium text-muted-foreground hover:bg-accent hover:text-foreground"
								onclick={cancelUploads}
							>
								{m['files.cancel_all_uploads']({})}
							</button>
						{/if}
					</div>
				</div>
				{#if !uploadsCollapsed}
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
									<button
										class="-mr-1 shrink-0 rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
										aria-label={m['files.cancel_upload']({})}
										title={m['files.cancel_upload']({})}
										onclick={() => cancelUpload(item.key)}
									>
										<X class="size-4" />
									</button>
								{/if}
							</li>
						{/each}
					</ul>
				{/if}
			</div>
		{/if}
	</div>
{/if}

<Dialog.Root open={previewing !== null} onOpenChange={(open) => !open && (previewing = null)}>
	<Dialog.Portal>
		<Dialog.Overlay class="fixed inset-0 z-50 bg-black/70" />
		{#if previewing}
			{@const file = previewing}
			{@const kind = kindOf(file)}
			<Dialog.Content
				class="fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] max-w-4xl -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-lg bg-background shadow-xl outline-none"
				onOpenAutoFocus={(event) => event.preventDefault()}
			>
				<div class="flex items-center justify-between gap-4 border-b p-3">
					<div class="min-w-0">
						<Dialog.Title class="truncate font-medium">{file.name}</Dialog.Title>
						<p class="text-xs text-muted-foreground">
							{formatBytes(file.size)} · {m['files.created_at']({
								time: formatDate(file.created_at, true)
							})}
						</p>
					</div>
					<div class="flex shrink-0 gap-1">
						<Button
							variant="ghost"
							size="icon"
							aria-label={m['files.share']({})}
							title={m['files.share']({})}
							class={file.share_token ? 'text-primary' : ''}
							onclick={() =>
								(sharing = {
									kind: 'file',
									id: file.id,
									name: file.name,
									token: file.share_token
								})}
						>
							<Share2 class="size-4" />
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
			</Dialog.Content>
		{/if}
	</Dialog.Portal>
</Dialog.Root>

{#if pending.length === 0 && exports.length === 0}
	<ScrollToTop raised={selecting} />
{/if}

<SelectionBar
	count={selected.size}
	total={entries.length}
	onToggleAll={() => selected.toggleAll(entries.map((entry) => entry.key))}
	onClear={() => selected.clear()}
>
	<SelectionBarAction
		label={m['files.download']({})}
		icon={Download}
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
	{#if selectionExtras.length}
		<SelectionBarAction
			label={m['files.more_actions']({})}
			icon={MoreVertical}
			onclick={(event: MouseEvent) => {
				const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
				menu = { x: rect.left, y: rect.top - 8, entries: selectionExtras };
			}}
		/>
	{/if}
</SelectionBar>

{#if notice}
	<div
		class="fixed left-1/2 z-[60] mb-(--player-h) max-w-[calc(100vw-2rem)] -translate-x-1/2 rounded-full bg-foreground px-4 py-2 text-sm text-background shadow-lg {selecting
			? 'bottom-24'
			: 'bottom-6'}"
		role="status"
	>
		{notice}
	</div>
{/if}

<ConnectionsDialog bind:open={connectionsOpen} />

<ShareDialog bind:target={sharing} onChanged={shareChanged} />
<FileInfoDialog bind:file={showingInfo} />
