<script lang="ts">
	import { onDestroy, onMount, tick, untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { MediaQuery, SvelteSet } from 'svelte/reactivity';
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
		Check,
		CheckCircle2,
		Copy,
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
		MailWarning,
		MoreVertical,
		Pencil,
		Plus,
		RefreshCw,
		RotateCw,
		Search,
		SkipForward,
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
	const dragType = 'application/x-files-move';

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
	let anchor: string | null = null;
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
	let dragging = $state(false);
	let dropTarget = $state<string | null>(null);
	// Touch: tap opens, long press selects and dragging extends it. Mouse: click selects and double click opens.
	let touchInput = false;
	const finePointer = new MediaQuery('pointer: fine');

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
	const dialogOpen = $derived(naming !== null || moving || confirmingDelete || previewing !== null);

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
		anchor = null;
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

	function setOrder(next: FileOrder) {
		order = next;
		remember('files.order', next);
		load();
	}

	function folderHref(id: number | null) {
		return id === null ? '/user/files' : `/user/files?folder=${id}`;
	}

	// Selection

	function selectOnly(key: string) {
		selected.clear();
		selected.add(key);
		anchor = key;
	}

	function toggle(key: string) {
		if (selected.has(key)) selected.delete(key);
		else selected.add(key);
		anchor = key;
	}

	/** Shift+click: everything between the last clicked item and this one. */
	function selectRange(key: string, keep: boolean) {
		const keys = entries.map((entry) => entry.key);
		const from = keys.indexOf(anchor ?? key);
		const to = keys.indexOf(key);
		if (!keep) selected.clear();
		const [start, end] = from === -1 ? [to, to] : [Math.min(from, to), Math.max(from, to)];
		for (const item of keys.slice(start, end + 1)) selected.add(item);
	}

	function selectAll() {
		for (const entry of entries) selected.add(entry.key);
	}

	function toggleAll() {
		if (selected.size === entries.length) selected.clear();
		else selectAll();
	}

	function onItemClick(event: MouseEvent, entry: Entry) {
		// Keyboard activation is handled in onItemKeydown.
		if (event.detail === 0) return;
		if (touchInput) {
			if (selecting) toggle(entry.key);
			else open(entry);
		} else if (event.shiftKey) selectRange(entry.key, event.metaKey || event.ctrlKey);
		else if (event.metaKey || event.ctrlKey) toggle(entry.key);
		else selectOnly(entry.key);
	}

	function onItemKeydown(event: KeyboardEvent, entry: Entry) {
		if (event.target !== event.currentTarget) return;
		if (event.key === 'Enter') {
			event.preventDefault();
			open(entry);
		} else if (event.key === ' ') {
			event.preventDefault();
			if (event.shiftKey) selectRange(entry.key, true);
			else toggle(entry.key);
		}
	}

	/** Clicking empty space clears the selection, as in a file manager. */
	function onBackgroundClick(event: MouseEvent) {
		const target = event.target as Element;
		if (!target.closest('[data-item], button, a, input, select, label, [role="toolbar"]')) {
			selected.clear();
		}
	}

	function open(entry: Entry) {
		if (entry.kind === 'folder') goto(folderHref(entry.id));
		else openPreview(entry.file);
	}

	// Menus

	function selectionMenu(): MenuEntry[] {
		const items = selectedEntries;
		const remove: MenuEntry = {
			label: m['files.delete']({}),
			icon: Trash2,
			danger: true,
			onSelect: () => (confirmingDelete = true)
		};
		const move: MenuEntry = {
			label: m['files.move']({}),
			icon: FolderInput,
			onSelect: () => (moving = true)
		};
		const download: MenuEntry = {
			label: m['files.download']({}),
			icon: Download,
			disabled: zipProgress?.status === 'running',
			onSelect: downloadSelected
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

	function onItemContextMenu(event: MouseEvent, entry: Entry) {
		// A touch long press selects instead.
		if (event.defaultPrevented) return;
		event.preventDefault();
		event.stopPropagation();
		if (!selected.has(entry.key)) selectOnly(entry.key);
		menu = { x: event.clientX, y: event.clientY, entries: selectionMenu() };
	}

	function onBackgroundContextMenu(event: MouseEvent) {
		const target = event.target as Element;
		if (event.defaultPrevented || target.closest('input, textarea, a, [role="menu"]')) return;
		event.preventDefault();
		selected.clear();
		menu = { x: event.clientX, y: event.clientY, entries: newMenu() };
	}

	function onMoreClick(event: MouseEvent, entry: Entry) {
		event.stopPropagation();
		if (!selected.has(entry.key)) selectOnly(entry.key);
		openMenuBelow(event.currentTarget as HTMLElement, selectionMenu());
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
				selectOnly(`d${folder.id}`);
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

	function selectedIds() {
		return {
			fileIds: selectedEntries.filter((entry) => entry.kind === 'file').map((entry) => entry.id),
			folderIds: selectedEntries.filter((entry) => entry.kind === 'folder').map((entry) => entry.id)
		};
	}

	async function moveSelected(target: { id: number | null; name: string }) {
		const { fileIds, folderIds } = selectedIds();
		if (target.id !== null && folderIds.includes(target.id)) return;
		error = '';
		try {
			await fileService.move(fileIds, folderIds, target.id);
			if (target.id !== folderId || searching) {
				files = files.filter((file) => !fileIds.includes(file.id));
				folders = folders.filter((folder) => !folderIds.includes(folder.id));
				count -= fileIds.length;
			}
			selected.clear();
			showNotice(m['files.moved']({ name: target.name }));
		} catch (err) {
			error = message(err);
		}
	}

	function onItemDragStart(event: DragEvent, entry: Entry) {
		if (!selected.has(entry.key)) selectOnly(entry.key);
		event.dataTransfer?.setData(dragType, entry.key);
		if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
		dragging = true;
	}

	function onItemDragEnd() {
		dragging = false;
		dropTarget = null;
	}

	/** Lets selected items be dropped on a folder or breadcrumb. */
	function dropZone(
		node: HTMLElement,
		target: { key: string; id: number | null; name: string; disabled?: boolean }
	) {
		const accepts = (event: DragEvent) =>
			dragging && !target.disabled && !!event.dataTransfer?.types.includes(dragType);
		const over = (event: DragEvent) => {
			if (!accepts(event)) return;
			event.preventDefault();
			event.dataTransfer!.dropEffect = 'move';
			dropTarget = target.key;
		};
		const leave = () => {
			if (dropTarget === target.key) dropTarget = null;
		};
		const drop = (event: DragEvent) => {
			if (!accepts(event)) return;
			event.preventDefault();
			event.stopPropagation();
			onItemDragEnd();
			moveSelected({ id: target.id, name: target.name });
		};
		node.addEventListener('dragover', over);
		node.addEventListener('dragleave', leave);
		node.addEventListener('drop', drop);
		return {
			update(next: typeof target) {
				target = next;
			},
			destroy() {
				node.removeEventListener('dragover', over);
				node.removeEventListener('dragleave', leave);
				node.removeEventListener('drop', drop);
			}
		};
	}

	// Uploading

	function handleFiles(event: Event) {
		const chosen = Array.from((event.currentTarget as HTMLInputElement).files ?? []);
		fileInput.value = '';
		error = '';
		uploadBatch(chosen.map((file) => ({ file, target: folderId })));
	}

	// Set while the "file already exists" dialog waits for an answer.
	let conflict = $state<{
		names: string[];
		resolve: (choice: ConflictChoice | null) => void;
	} | null>(null);

	function askConflict(names: string[]) {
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
		uploadTree(
			chosen.map((file) => ({
				file,
				dirs: (file.webkitRelativePath || file.name).split('/').slice(0, -1)
			}))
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
		const tree: TreeFile[] = [];
		for (const root of roots) {
			if (root instanceof File) tree.push({ file: root, dirs: [] });
			else if (root) await walk(root, [], tree);
		}
		uploadTree(tree);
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

	/** Photo-picker style: after a long press, dragging selects or deselects the items passed over. */
	let dragSelect: {
		keys: string[];
		from: number;
		add: boolean;
		before: Record<string, boolean>;
	} | null = null;

	function startDragSelect(key: string) {
		const keys = entries.map((entry) => entry.key);
		const before: Record<string, boolean> = {};
		for (const item of selected) before[item] = true;
		dragSelect = { keys, from: keys.indexOf(key), add: !selected.has(key), before };
		dragSelectTo(key);
	}

	function dragSelectTo(key: string) {
		if (!dragSelect) return;
		const { keys, from, add, before } = dragSelect;
		const to = keys.indexOf(key);
		if (from === -1 || to === -1) return;
		const [start, end] = [Math.min(from, to), Math.max(from, to)];
		keys.forEach((item, index) => {
			const on = index >= start && index <= end ? add : before[item];
			if (on) selected.add(item);
			else selected.delete(item);
		});
		anchor = key;
	}

	function scrollParent(node: HTMLElement): Element {
		for (let el = node.parentElement; el; el = el.parentElement) {
			const { overflowY } = getComputedStyle(el);
			if (/(auto|scroll)/.test(overflowY) && el.scrollHeight > el.clientHeight) return el;
		}
		return document.scrollingElement ?? document.documentElement;
	}

	/** A 500ms touch hold selects the item and starts drag selection; the click that ends the hold is swallowed. */
	function longPress(node: HTMLElement, key: string) {
		let timer: ReturnType<typeof setTimeout> | undefined;
		let fired = false;
		let touch = false;
		let dragging = false;
		let origin = { x: 0, y: 0 };
		let point = { x: 0, y: 0 };
		let frame = 0;
		const cancel = () => clearTimeout(timer);
		const hit = () => {
			const item = document.elementFromPoint(point.x, point.y)?.closest<HTMLElement>('[data-item]');
			if (item?.dataset.item) dragSelectTo(item.dataset.item);
		};
		// Scrolls while the finger rests near the top or bottom edge.
		const autoScroll = () => {
			if (!dragging) return;
			const scroller = scrollParent(node);
			const rect =
				scroller === document.scrollingElement
					? { top: 0, bottom: window.innerHeight }
					: scroller.getBoundingClientRect();
			const edge = 64;
			const speed =
				point.y < rect.top + edge
					? -Math.ceil((rect.top + edge - point.y) / 4)
					: point.y > rect.bottom - edge
						? Math.ceil((point.y - rect.bottom + edge) / 4)
						: 0;
			if (speed) {
				scroller.scrollBy(0, speed);
				hit();
			}
			frame = requestAnimationFrame(autoScroll);
		};
		const stop = () => {
			dragging = false;
			cancelAnimationFrame(frame);
			dragSelect = null;
		};
		const down = (event: PointerEvent) => {
			if (event.button !== 0) return;
			fired = false;
			touch = event.pointerType !== 'mouse';
			if (!touch) return;
			origin = point = { x: event.clientX, y: event.clientY };
			timer = setTimeout(() => {
				fired = true;
				dragging = true;
				navigator.vibrate?.(30);
				startDragSelect(key);
				frame = requestAnimationFrame(autoScroll);
			}, 500);
		};
		const move = (event: PointerEvent) => {
			if (Math.hypot(event.clientX - origin.x, event.clientY - origin.y) > 10) cancel();
		};
		const touchMove = (event: TouchEvent) => {
			if (!dragging) return;
			if (event.cancelable) event.preventDefault();
			const finger = event.touches[0];
			point = { x: finger.clientX, y: finger.clientY };
			hit();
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
		const listeners: [string, EventListener, AddEventListenerOptions?][] = [
			['pointerdown', down as EventListener],
			['pointermove', move as EventListener],
			['pointerup', cancel],
			['pointercancel', cancel],
			['pointerleave', cancel],
			['touchmove', touchMove as EventListener, { passive: false }],
			['touchend', stop],
			['touchcancel', stop],
			['click', click as EventListener, { capture: true }],
			['contextmenu', menu]
		];
		for (const [name, handler, options] of listeners) node.addEventListener(name, handler, options);
		return {
			update(next: string) {
				key = next;
			},
			destroy() {
				cancel();
				stop();
				for (const [name, handler, options] of listeners)
					node.removeEventListener(name, handler, options);
			}
		};
	}

	// Downloading and deleting

	async function download(file: StoredFile) {
		try {
			window.location.href = await fileService.downloadUrl(file.id);
		} catch (err) {
			error = message(err);
		}
	}

	async function downloadSelected() {
		error = '';
		const { fileIds, folderIds } = selectedIds();
		if (fileIds.length === 1 && folderIds.length === 0) {
			const entry = selectedEntries[0];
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

	async function removeSelected() {
		confirmingDelete = false;
		error = '';
		const targets = selectedEntries;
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
		if (dialogOpen || menu) return;
		const target = event.target as HTMLElement;
		if (target.closest('input, textarea, select, [contenteditable="true"]')) return;
		const command = event.metaKey || event.ctrlKey;
		if (event.key === 'Escape') selected.clear();
		else if (command && event.key.toLowerCase() === 'a') {
			event.preventDefault();
			selectAll();
		} else if ((event.key === 'Delete' || event.key === 'Backspace') && selecting) {
			event.preventDefault();
			confirmingDelete = true;
		} else if (event.key === 'F2' && selectedEntries.length === 1) {
			event.preventDefault();
			startRename(selectedEntries[0]);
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

<!-- Stop the browser from opening files dropped outside the list. -->
<svelte:window
	onkeydown={onKeydown}
	onpointerdowncapture={(event) => (touchInput = event.pointerType === 'touch')}
	ondragover={(event) => hasFiles(event) && event.preventDefault()}
	ondrop={(event) => hasFiles(event) && event.preventDefault()}
/>

<svelte:head>
	<title>{path.at(-1)?.name ?? m['files.title']({})}</title>
</svelte:head>

{#snippet progressBar(percent: number, failed = false)}
	<div class="h-1.5 w-full overflow-hidden rounded-full bg-muted">
		<div
			class="h-full bg-primary transition-all"
			class:bg-destructive={failed}
			style="width: {failed ? 100 : percent}%"
		></div>
	</div>
{/snippet}

{#snippet moreButton(entry: Entry, extra = '')}
	<button
		type="button"
		class="flex size-8 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none {extra}"
		aria-label={m['files.more_actions']({})}
		title={m['files.more_actions']({})}
		onclick={(event) => onMoreClick(event, entry)}
		ondblclick={(event) => event.stopPropagation()}
	>
		<MoreVertical class="size-4" />
	</button>
{/snippet}

{#snippet selectedMark(entry: Entry)}
	{#if selected.has(entry.key)}
		<span
			class="flex size-5 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground"
		>
			<Check class="size-3.5" />
		</span>
	{/if}
{/snippet}

<!-- Clicks and right-clicks on empty space; the keyboard has its own shortcuts. -->
<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
<div
	class="relative container mx-auto min-h-[calc(100vh-8rem)] max-w-5xl px-4 pt-6 pb-24 sm:py-12"
	role="region"
	aria-label={m['files.title']({})}
	onclick={onBackgroundClick}
	oncontextmenu={onBackgroundContextMenu}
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
		class="fixed right-4 bottom-6 z-40 flex size-14 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-lg transition-transform active:scale-95 sm:hidden"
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
				class="h-9 w-9 appearance-none rounded-md border bg-background pl-8 text-sm text-transparent sm:w-auto sm:appearance-auto sm:pr-8 sm:text-foreground"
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
		{#if selecting}
			<div
				class="sticky top-2 z-30 flex w-full flex-wrap items-center gap-1 rounded-full bg-muted px-2 py-1 text-sm shadow-sm sm:static sm:shadow-none"
				role="toolbar"
				aria-label={m['files.selected']({ count: selected.size })}
			>
				<Button
					variant="ghost"
					size="icon"
					class="rounded-full"
					aria-label={m['files.clear_selection']({})}
					onclick={() => selected.clear()}
				>
					<X class="size-4" />
				</Button>
				<label class="mr-2 flex cursor-pointer items-center gap-2">
					<input
						type="checkbox"
						class="size-4 accent-primary"
						aria-label={m['files.select_all']({})}
						checked={selected.size === entries.length}
						indeterminate={selected.size < entries.length}
						onchange={toggleAll}
					/>
					{m['files.selected']({ count: selected.size })}
				</label>
				<Button
					variant="ghost"
					size="icon"
					class="rounded-full"
					aria-label={m['files.download']({})}
					title={m['files.download']({})}
					disabled={zipProgress?.status === 'running'}
					onclick={downloadSelected}
				>
					<Download class="size-4" />
				</Button>
				<Button
					variant="ghost"
					size="icon"
					class="rounded-full"
					aria-label={m['files.move']({})}
					title={m['files.move']({})}
					onclick={() => (moving = true)}
				>
					<FolderInput class="size-4" />
				</Button>
				<Button
					variant="ghost"
					size="icon"
					class="rounded-full text-destructive hover:bg-destructive/10 hover:text-destructive"
					aria-label={m['files.delete']({})}
					title={m['files.delete']({})}
					onclick={() => (confirmingDelete = true)}
				>
					<Trash2 class="size-4" />
				</Button>
				<Button
					variant="ghost"
					size="icon"
					class="rounded-full"
					aria-label={m['files.more_actions']({})}
					title={m['files.more_actions']({})}
					onclick={(event: MouseEvent) =>
						openMenuBelow(event.currentTarget as HTMLElement, selectionMenu())}
				>
					<MoreVertical class="size-4" />
				</Button>
			</div>
		{:else}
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
						class:ring-2={dropTarget === 'root'}
						class:ring-primary={dropTarget === 'root'}
						use:dropZone={{
							key: 'root',
							id: null,
							name: m['files.my_files']({}),
							disabled: folderId === null
						}}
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
							class:ring-2={dropTarget === `c${crumb.id}`}
							class:ring-primary={dropTarget === `c${crumb.id}`}
							aria-current={last ? 'page' : undefined}
							use:dropZone={{ key: `c${crumb.id}`, id: crumb.id, name: crumb.name, disabled: last }}
						>
							{crumb.name}
						</a>
					{/each}
				{/if}
			</nav>
		{/if}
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
							role="button"
							tabindex="0"
							aria-label={entry.name}
							aria-pressed={active}
							draggable={finePointer.current}
							class="group flex items-center gap-3 rounded-lg border py-1.5 pr-1 pl-3 text-sm font-medium transition-colors outline-none select-none [-webkit-touch-callout:none] focus-visible:ring-2 focus-visible:ring-ring {active
								? 'border-primary/40 bg-primary/10'
								: 'bg-card hover:bg-accent'}"
							class:ring-2={dropTarget === entry.key}
							class:ring-primary={dropTarget === entry.key}
							use:longPress={entry.key}
							use:dropZone={{ key: entry.key, id: entry.id, name: entry.name, disabled: active }}
							onclick={(event) => onItemClick(event, entry)}
							ondblclick={() => !touchInput && open(entry)}
							onkeydown={(event) => onItemKeydown(event, entry)}
							oncontextmenu={(event) => onItemContextMenu(event, entry)}
							ondragstart={(event) => onItemDragStart(event, entry)}
							ondragend={onItemDragEnd}
						>
							<FolderIcon class="size-5 shrink-0 fill-current text-muted-foreground" />
							<span class="line-clamp-2 min-w-0 flex-1 break-words sm:truncate" title={entry.name}>
								{entry.name}
							</span>
							{@render selectedMark(entry)}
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
						role="button"
						tabindex="0"
						aria-label={entry.name}
						aria-pressed={active}
						draggable={finePointer.current}
						class="group relative flex flex-col overflow-hidden rounded-lg border text-left transition-colors outline-none select-none [-webkit-touch-callout:none] focus-visible:ring-2 focus-visible:ring-ring {active
							? 'border-primary/40 bg-primary/10'
							: 'bg-card hover:bg-accent'}"
						use:longPress={entry.key}
						onclick={(event) => onItemClick(event, entry)}
						ondblclick={() => !touchInput && open(entry)}
						onkeydown={(event) => onItemKeydown(event, entry)}
						oncontextmenu={(event) => onItemContextMenu(event, entry)}
						ondragstart={(event) => onItemDragStart(event, entry)}
						ondragend={onItemDragEnd}
					>
						<span
							class="order-2 flex items-start gap-2 pt-1.5 pr-1 pl-3 sm:order-1 sm:items-center sm:pb-1.5"
						>
							<Icon class="mt-0.5 size-4 shrink-0 text-muted-foreground sm:mt-0" />
							<span
								class="line-clamp-2 min-w-0 flex-1 text-sm font-medium break-words sm:truncate"
								title={file.name}
							>
								{file.name}
							</span>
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
							{#if active}
								<span class="absolute top-2 left-2">{@render selectedMark(entry)}</span>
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
				class="hidden grid-cols-[1fr_8rem_6rem_2.5rem] gap-3 border-b px-4 py-2 text-xs font-medium text-muted-foreground sm:grid"
			>
				<span>{m['files.name']({})}</span>
				<span>{m['files.modified']({})}</span>
				<span>{m['files.size']({})}</span>
				<span></span>
			</div>
			<ul class="divide-y">
				{#each entries as entry (entry.key)}
					{@const active = selected.has(entry.key)}
					<li>
						<div
							data-item={entry.key}
							role="button"
							tabindex="0"
							aria-label={entry.name}
							aria-pressed={active}
							draggable={finePointer.current}
							class="grid grid-cols-[1fr_2.5rem] items-center gap-3 px-4 py-1.5 text-sm outline-none select-none [-webkit-touch-callout:none] focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset sm:grid-cols-[1fr_8rem_6rem_2.5rem] {active
								? 'bg-primary/10'
								: 'hover:bg-accent'}"
							class:ring-2={dropTarget === entry.key}
							class:ring-primary={dropTarget === entry.key}
							use:longPress={entry.key}
							use:dropZone={{
								key: entry.key,
								id: entry.id,
								name: entry.name,
								disabled: entry.kind === 'file' || active
							}}
							onclick={(event) => onItemClick(event, entry)}
							ondblclick={() => !touchInput && open(entry)}
							onkeydown={(event) => onItemKeydown(event, entry)}
							oncontextmenu={(event) => onItemContextMenu(event, entry)}
							ondragstart={(event) => onItemDragStart(event, entry)}
							ondragend={onItemDragEnd}
						>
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
										<span class="truncate font-medium">{entry.name}</span>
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
								{@render selectedMark(entry)}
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
	movingFolderIds={selectedIds().folderIds}
	count={selected.size}
	onMove={moveSelected}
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
				{m['files.delete_description']({ count: selected.size })}
			</Dialog.Description>
			<div class="mt-6 flex justify-end gap-2">
				<Button variant="ghost" onclick={() => (confirmingDelete = false)}>
					{m['files.cancel']({})}
				</Button>
				<Button variant="destructive" onclick={removeSelected}>{m['files.delete']({})}</Button>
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
				<Dialog.Title class="text-lg font-semibold">
					{m['files.conflict_title']({ count: names.length })}
				</Dialog.Title>
				<Dialog.Description class="mt-2 text-sm text-muted-foreground">
					{m['files.conflict_description']({ count: names.length })}
				</Dialog.Description>
				<ul class="mt-3 max-h-28 overflow-y-auto rounded-md border bg-muted/40 px-3 py-2 text-sm">
					{#each names.slice(0, 20) as name, index (index)}
						<li class="truncate">{name}</li>
					{/each}
					{#if names.length > 20}
						<li class="text-muted-foreground">
							{m['files.conflict_more']({ count: names.length - 20 })}
						</li>
					{/if}
				</ul>
				<div class="mt-4 grid gap-2">
					{#each [{ choice: 'replace', icon: RefreshCw, label: m['files.conflict_replace']({}), hint: m['files.conflict_replace_hint']({}) }, { choice: 'keep_both', icon: Copy, label: m['files.conflict_keep_both']({}), hint: m['files.conflict_keep_both_hint']({}) }, { choice: 'skip', icon: SkipForward, label: m['files.conflict_skip']({}), hint: m['files.conflict_skip_hint']({}) }] as option (option.choice)}
						<button
							class="flex items-center gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
							onclick={() => answerConflict(option.choice as ConflictChoice)}
						>
							<option.icon class="size-5 shrink-0 text-muted-foreground" />
							<span class="min-w-0">
								<span class="block text-sm font-medium">{option.label}</span>
								<span class="block text-xs text-muted-foreground">{option.hint}</span>
							</span>
						</button>
					{/each}
				</div>
				<div class="mt-4 flex justify-end">
					<Button variant="ghost" onclick={() => answerConflict(null)}>
						{m['files.cancel']({})}
					</Button>
				</div>
			{/if}
		</Dialog.Content>
	</Dialog.Portal>
</Dialog.Root>

{#if pending.length > 0}
	<div
		class="fixed right-4 bottom-24 z-[55] w-80 max-w-[calc(100vw-2rem)] overflow-hidden rounded-lg border bg-background shadow-xl sm:bottom-4"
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

{#if notice}
	<div
		class="fixed bottom-6 left-1/2 z-[60] max-w-[calc(100vw-2rem)] -translate-x-1/2 rounded-full bg-foreground px-4 py-2 text-sm text-background shadow-lg"
		role="status"
	>
		{notice}
	</div>
{/if}
