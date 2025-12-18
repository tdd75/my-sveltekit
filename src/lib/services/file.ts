import * as m from '#lib/paraglide/messages.js';

import { apiClient } from './api-client';
import { API_BASE_URL, wsUrl } from './api-url';
import { uploadService } from './upload';

export interface StoredFile {
	id: number;
	name: string;
	content_type: string;
	size: number;
	created_at: string;
	share_token?: string;
	preview_url?: string;
	thumbnail_url?: string;
	download_url?: string;
}

/** `-` prefix sorts descending. */
export type FileOrder = '-created_at' | 'created_at' | 'name' | '-name' | '-size' | 'size';

export interface FileList {
	items: StoredFile[];
	count: number;
	used_bytes: number;
	quota_bytes: number | null;
}

export interface TaskProgress {
	task_id: string;
	percent: number;
	status: 'running' | 'completed' | 'failed';
	message: string;
	result: { download_url?: string } | null;
}

async function json<T>(response: Response): Promise<T> {
	if (!response.ok) {
		const error = await response.json().catch(() => ({}));
		throw new Error(error.message || m['files.error_failed']({}));
	}
	return response.json();
}

export const fileService = {
	async list(page = 1, pageSize = 20, orderBy: FileOrder = '-created_at'): Promise<FileList> {
		return json(
			await apiClient.get(
				`/api/v1/file/?page=${page}&page_size=${pageSize}&order_by=${encodeURIComponent(orderBy)}`
			)
		);
	},

	async upload(file: File, onProgress?: (percent: number) => void): Promise<StoredFile> {
		const uploadId = await uploadService.uploadFile(file, 'file', onProgress);
		return json(
			await apiClient.post('/api/v1/file/', { body: JSON.stringify({ upload_id: uploadId }) })
		);
	},

	async downloadUrl(id: number): Promise<string> {
		const file = await json<StoredFile>(await apiClient.get(`/api/v1/file/${id}/`));
		return file.download_url ?? '';
	},

	async remove(id: number): Promise<void> {
		const response = await apiClient.delete(`/api/v1/file/${id}/`);
		if (!response.ok) throw new Error(m['files.error_failed']({}));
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

	/** Starts a background zip of the given files and returns its task id. */
	async exportZip(ids: number[]): Promise<string> {
		const { task_id } = await json<{ task_id: string }>(
			await apiClient.post('/api/v1/file/export/', { body: JSON.stringify({ ids }) })
		);
		return task_id;
	},

	/** Streams progress of a background task; returns a function that stops listening. */
	watchTask(taskId: string, onProgress: (progress: TaskProgress) => void): () => void {
		const socket = new WebSocket(wsUrl(`/ws/v1/task/${taskId}/`));
		socket.onmessage = (event) => {
			const message = JSON.parse(event.data);
			if (message.event_type !== 'task_progress') return;
			onProgress(message.data);
			if (message.data.status !== 'running') socket.close();
		};
		return () => socket.close();
	}
};
