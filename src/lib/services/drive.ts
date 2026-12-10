import * as m from '#lib/paraglide/messages.js';
import { apiClient } from './api-client';
import { API_BASE_URL } from './api-url';

export interface DriveItem {
	id: string;
	name: string;
	is_folder: boolean;
	size: number | null;
}

export interface DriveStatus {
	/** Whether the server can connect to Google at all. */
	available: boolean;
	connected: boolean;
	email: string | null;
}

/** `from_drive` copies a Drive folder into the app, `to_drive` the other way. */
export type DriveDirection = 'from_drive' | 'to_drive';

export interface DriveTransfer {
	direction: DriveDirection;
	/** My Drive when null. */
	drive_folder_id: string | null;
	/** The app's top level when null. */
	folder_id: number | null;
}

async function json<T>(response: Response): Promise<T> {
	if (!response.ok) {
		const error = await response.json().catch(() => ({}));
		throw new Error(error.message || m['files.error_failed']({}));
	}
	return response.json();
}

export const driveService = {
	/** Opening this sends the browser to Google and back to the connection settings. */
	connectUrl: `${API_BASE_URL}/api/v1/drive/connect/`,

	async status(): Promise<DriveStatus> {
		return json(await apiClient.get('/api/v1/drive/'));
	},

	/** Folders and files inside a Drive folder; My Drive's top level when `parentId` is null. */
	async items(parentId: string | null): Promise<DriveItem[]> {
		const params = parentId ? `?${new URLSearchParams({ parent_id: parentId })}` : '';
		return json(await apiClient.get(`/api/v1/drive/item/${params}`));
	},

	/** Starts copying a folder and returns the task id. */
	async transfer(body: DriveTransfer): Promise<string> {
		const task = await json<{ task_id: string }>(
			await apiClient.post('/api/v1/drive/transfer/', { body: JSON.stringify(body) })
		);
		return task.task_id;
	},

	async disconnect(): Promise<void> {
		const response = await apiClient.delete('/api/v1/drive/');
		if (!response.ok) await json(response);
	}
};
