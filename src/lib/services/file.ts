import * as m from '#lib/paraglide/messages.js';

import { apiClient } from './api-client';
import { authService } from './auth';
import { API_BASE_URL, wsUrl } from './api-url';
import { uploadService } from './upload';

export interface StoredFile {
	id: number;
	name: string;
	folder_id?: number | null;
	content_type: string;
	size: number;
	created_at: string;
	share_token?: string;
	preview_url?: string;
	thumbnail_url?: string;
	download_url?: string;
}

/** `-` prefix sorts descending. */
/** How an upload treats a file with the same name in its folder. */
export type ConflictPolicy = 'replace' | 'keep_both';

export type MediaKind = 'audio' | 'video' | 'image' | 'document';

export type FileOrder = '-created_at' | 'created_at' | 'name' | '-name' | '-size' | 'size';

export interface Folder {
	id: number;
	name: string;
	parent_id: number | null;
	created_at: string;
	/** Ancestors from the top level down, ending with the folder; only on `folderService.get`. */
	path?: { id: number; name: string }[];
	/** Bytes of every file inside, nested folders included; only when listing. */
	size?: number;
	share_token?: string;
}

/** One folder of a shared folder, as anyone with the link sees it. */
export interface SharedFolder {
	id: number;
	name: string;
	/** From the shared folder down to this one. */
	path: { id: number; name: string }[];
	folders: { id: number; name: string }[];
	/** `download_url` is a path on the API. */
	files: StoredFile[];
}

export interface FileList {
	items: StoredFile[];
	count: number;
	used_bytes: number;
	extensions: string[];
	quota_bytes: number | null;
}

/** `all` songs, those `missing` a cover, or only the `selected` ones. */
export type CoverScope = 'all' | 'missing' | 'selected';

export interface TaskProgress {
	task_id: string;
	percent: number;
	status: 'running' | 'completed' | 'failed';
	message: string;
	result: { download_url?: string; name?: string; file?: StoredFile } | null;
}

async function json<T>(response: Response): Promise<T> {
	if (!response.ok) {
		const error = await response.json().catch(() => ({}));
		throw new Error(error.message || m['files.error_failed']({}));
	}
	return response.json();
}

export const fileService = {
	async list(
		page = 1,
		pageSize = 20,
		orderBy: FileOrder | '' = '',
		name = '',
		folderId: number | null = null,
		ext = '',
		media: MediaKind | '' = ''
	): Promise<FileList> {
		const params = new URLSearchParams({
			page: String(page),
			page_size: String(pageSize),
			order_by: orderBy || '-created_at'
		});
		if (name.trim()) params.set('name', name.trim());
		if (ext) params.set('ext', ext);
		if (media) params.set('media', media);
		if (!name.trim() && !ext && !media && folderId !== null)
			params.set('folder_id', String(folderId));
		return json(await apiClient.get(`/api/v1/file/?${params}`));
	},

	async upload(
		file: File,
		onProgress?: (percent: number) => void,
		folderId: number | null = null,
		onConflict: ConflictPolicy = 'keep_both',
		signal?: AbortSignal
	): Promise<StoredFile> {
		const uploadId = await uploadService.uploadFile(file, 'file', onProgress, signal);
		try {
			return await json<StoredFile>(
				await apiClient.post('/api/v1/file/', {
					signal,
					body: JSON.stringify({
						upload_id: uploadId,
						folder_id: folderId,
						on_conflict: onConflict
					})
				})
			);
		} catch (err) {
			uploadService.cancel(uploadId);
			throw err;
		}
	},

	/** Which of `names` already exist in the folder. */
	async conflicts(folderId: number | null, names: string[]): Promise<string[]> {
		const result = await json<{ names: string[] }>(
			await apiClient.post('/api/v1/file/conflicts/', {
				body: JSON.stringify({ folder_id: folderId, names })
			})
		);
		return result.names;
	},

	async rename(id: number, name: string): Promise<StoredFile> {
		return json(await apiClient.patch(`/api/v1/file/${id}/`, { body: JSON.stringify({ name }) }));
	},

	/** Moves files and folders into `targetId`, or to the top level when it is null. */
	async move(fileIds: number[], folderIds: number[], targetId: number | null): Promise<void> {
		const response = await apiClient.post('/api/v1/file/move/', {
			body: JSON.stringify({ file_ids: fileIds, folder_ids: folderIds, target_id: targetId })
		});
		if (!response.ok) await json(response);
	},

	async get(id: number): Promise<StoredFile> {
		return json(await apiClient.get(`/api/v1/file/${id}/`));
	},

	/** Sets the cover from a picture on this device, or from an image already in the library. */
	async setCover(id: number, picture: File | StoredFile): Promise<StoredFile> {
		const body =
			picture instanceof File
				? { upload_id: await uploadService.uploadFile(picture, 'cover') }
				: { file_id: picture.id };
		return json(await apiClient.put(`/api/v1/file/${id}/cover/`, { body: JSON.stringify(body) }));
	},

	/** Starts finding covers for songs and returns the task id. */
	async findCovers(scope: CoverScope, fileIds: number[] = []): Promise<string> {
		const task = await json<{ task_id: string }>(
			await apiClient.post('/api/v1/file/cover/find/', {
				body: JSON.stringify({ scope, file_ids: fileIds })
			})
		);
		return task.task_id;
	},

	async downloadUrl(id: number): Promise<string> {
		const file = await json<StoredFile>(await apiClient.get(`/api/v1/file/${id}/`));
		return file.download_url ?? '';
	},

	async remove(id: number): Promise<void> {
		const response = await apiClient.delete(`/api/v1/file/${id}/`);
		if (!response.ok) await json(response);
	},

	/** Turns on the public link and returns its token. */
	async share(id: number): Promise<string> {
		const file = await json<StoredFile>(await apiClient.post(`/api/v1/file/${id}/share/`));
		return file.share_token!;
	},

	async unshare(id: number): Promise<void> {
		const response = await apiClient.delete(`/api/v1/file/${id}/share/`);
		if (!response.ok) throw new Error(m['files.error_failed']({}));
	},

	shareUrl(token: string): string {
		return `${API_BASE_URL || window.location.origin}/api/v1/share/${token}/`;
	},

	/** Starts a background zip of the given files and folders and returns its task id. */
	/** Queues a zip; `name` is what the download saves as. */
	async exportZip(
		ids: number[],
		folderIds: number[] = []
	): Promise<{ task_id: string; name: string }> {
		return json(
			await apiClient.post('/api/v1/file/export/', {
				body: JSON.stringify({ ids, folder_ids: folderIds })
			})
		);
	},

	/** Last known progress of the caller's tasks; ids the server no longer knows are left out. */
	async taskStatuses(ids: string[]): Promise<TaskProgress[]> {
		const params = new URLSearchParams({ ids: ids.join(',') });
		const list = await json<{ items: TaskProgress[] }>(
			await apiClient.get(`/api/v1/task/?${params}`)
		);
		return list.items;
	},

	/** Asks a running task to stop; it finishes the current file first. */
	async cancelTask(taskId: string): Promise<void> {
		const response = await apiClient.delete(`/api/v1/task/${taskId}/`);
		if (!response.ok) await json(response);
	},

	/** Cancels a queued or running export, or deletes a finished export's zip. */
	async deleteExport(taskId: string): Promise<void> {
		const response = await apiClient.delete(`/api/v1/file/export/${taskId}/`);
		// 404 means nothing is left to cancel or delete.
		if (!response.ok && response.status !== 404) await json(response);
	},

	/** Streams progress of a background task, reconnecting until it ends; returns a stop function. */
	watchTask(taskId: string, onProgress: (progress: TaskProgress) => void): () => void {
		let socket: WebSocket;
		let stopped = false;
		let failures = 0;
		let retry: ReturnType<typeof setTimeout>;
		const connect = () => {
			let received = false;
			socket = new WebSocket(wsUrl(`/ws/v1/task/${taskId}/`));
			socket.onmessage = (event) => {
				received = true;
				failures = 0;
				const message = JSON.parse(event.data);
				if (message.event_type !== 'task_progress') return;
				onProgress(message.data);
				if (message.data.status !== 'running') stopped = true;
				if (stopped) socket.close();
			};
			socket.onclose = async () => {
				if (stopped) return;
				// Closing before any message usually means the access token expired.
				if (!received) await authService.refreshAccessToken().catch(() => {});
				const delay = Math.min(500 * 2 ** failures++, 10_000);
				if (!stopped) retry = setTimeout(connect, delay);
			};
		};
		connect();
		return () => {
			stopped = true;
			clearTimeout(retry);
			socket.close();
		};
	}
};

export const folderService = {
	/** Subfolders of `parentId` (the top level when null), or every folder matching `name`. */
	async list(parentId: number | null, name = ''): Promise<Folder[]> {
		const params = new URLSearchParams();
		if (name.trim()) params.set('name', name.trim());
		else if (parentId !== null) params.set('parent_id', String(parentId));
		const list = await json<{ items: Folder[] }>(await apiClient.get(`/api/v1/folder/?${params}`));
		return list.items;
	},

	async get(id: number): Promise<Folder> {
		return json(await apiClient.get(`/api/v1/folder/${id}/`));
	},

	async create(name: string, parentId: number | null): Promise<Folder> {
		return json(
			await apiClient.post('/api/v1/folder/', {
				body: JSON.stringify({ name, parent_id: parentId })
			})
		);
	},

	async rename(id: number, name: string): Promise<Folder> {
		return json(await apiClient.patch(`/api/v1/folder/${id}/`, { body: JSON.stringify({ name }) }));
	},

	async remove(id: number): Promise<void> {
		const response = await apiClient.delete(`/api/v1/folder/${id}/`);
		if (!response.ok) await json(response);
	},

	/** Turns on the public link and returns its token. */
	async share(id: number): Promise<string> {
		const folder = await json<Folder>(await apiClient.post(`/api/v1/folder/${id}/share/`));
		return folder.share_token!;
	},

	async unshare(id: number): Promise<void> {
		const response = await apiClient.delete(`/api/v1/folder/${id}/share/`);
		if (!response.ok) throw new Error(m['files.error_failed']({}));
	},

	/** The page anyone with the link opens. */
	shareUrl(token: string): string {
		return `${window.location.origin}/s/${token}`;
	},

	/** A folder of a shared tree; needs no sign-in. */
	async shared(token: string, folderId: number | null): Promise<SharedFolder> {
		const query = folderId === null ? '' : `?folder_id=${folderId}`;
		const response = await fetch(`${API_BASE_URL}/api/v1/share/folder/${token}/${query}`);
		return json(response);
	},

	apiUrl(path: string): string {
		return `${API_BASE_URL || window.location.origin}${path}`;
	}
};
