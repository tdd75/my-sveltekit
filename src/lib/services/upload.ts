import * as m from '#lib/paraglide/messages.js';

import { apiClient } from './api-client';

export type UploadKind = 'avatar' | 'cover' | 'file';

export interface PresignedUpload {
	upload_id: number;
	method: string;
	upload_url: string;
	headers: Record<string, string>;
	expires_in: number;
}

export const uploadService = {
	/**
	 * Uploads a file straight to storage and returns the upload id to pass to the API,
	 * e.g. `avatar_upload_id` when updating the profile.
	 */
	async uploadFile(
		file: File,
		kind: UploadKind,
		onProgress?: (percent: number) => void,
		signal?: AbortSignal
	): Promise<number> {
		const response = await apiClient.post('/api/v1/upload/presign/', {
			signal,
			body: JSON.stringify({
				kind,
				content_type: file.type || 'application/octet-stream',
				size: file.size,
				file_name: file.name
			})
		});

		if (!response.ok) {
			const error = await response.json().catch(() => ({}));
			throw new Error(error.message || m['upload.error_failed']({}));
		}

		const presigned: PresignedUpload = await response.json();
		try {
			const ok = onProgress
				? await sendWithProgress(presigned, file, onProgress, signal)
				: (
						await fetch(presigned.upload_url, {
							method: presigned.method,
							headers: presigned.headers,
							body: file,
							signal
						})
					).ok;

			signal?.throwIfAborted();
			if (!ok) {
				throw new Error(m['upload.error_failed']({}));
			}
		} catch (err) {
			uploadService.cancel(presigned.upload_id);
			throw err;
		}

		return presigned.upload_id;
	},

	/** Drops an unfinished upload so its size stops counting toward the quota. */
	cancel(uploadId: number) {
		apiClient.delete(`/api/v1/upload/${uploadId}/`).catch(() => {});
	}
};

// fetch cannot report upload progress, XMLHttpRequest can
function sendWithProgress(
	presigned: PresignedUpload,
	file: File,
	onProgress: (percent: number) => void,
	signal?: AbortSignal
): Promise<boolean> {
	return new Promise((resolve) => {
		const xhr = new XMLHttpRequest();
		signal?.addEventListener('abort', () => xhr.abort(), { once: true });
		xhr.open(presigned.method, presigned.upload_url);
		for (const [name, value] of Object.entries(presigned.headers)) {
			xhr.setRequestHeader(name, value);
		}
		xhr.upload.onprogress = (event) => {
			if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100));
		};
		xhr.onload = () => resolve(xhr.status >= 200 && xhr.status < 300);
		xhr.onerror = () => resolve(false);
		xhr.onabort = () => resolve(false);
		xhr.send(file);
	});
}
