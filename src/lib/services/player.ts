import { apiClient } from './api-client';
import type { StoredFile } from './file';
import type { Repeat } from '#lib/playlist.js';

/** What the server keeps so music resumes after a reload and on other devices. */
export interface PlayerSnapshot {
	queue: number[];
	current: number;
	/** Seconds into the current track. */
	position: number;
	shuffle: boolean;
	repeat: Repeat;
}

export interface SavedPlayer extends Omit<PlayerSnapshot, 'queue'> {
	queue: StoredFile[];
	updated_at: string | null;
}

/** Asks the server to queue the whole library, or the part matching `name`, shuffled there when asked. */
export interface PlayRequest {
	media: 'audio';
	name?: string;
	playlist_id?: number;
	file_id?: number;
	shuffle: boolean;
	repeat: Repeat;
	position?: number;
}

export const playerService = {
	async get(): Promise<SavedPlayer> {
		const response = await apiClient.get('/api/v1/player/');
		if (!response.ok) throw new Error(`player ${response.status}`);
		return response.json();
	},

	async play(request: PlayRequest): Promise<SavedPlayer> {
		const response = await apiClient.post('/api/v1/player/play/', {
			body: JSON.stringify(request)
		});
		if (!response.ok) throw new Error(`player ${response.status}`);
		return response.json();
	},

	/** `keepalive` lets the save finish while the page is closing. */
	async save(snapshot: PlayerSnapshot, keepalive = false): Promise<void> {
		await apiClient.put('/api/v1/player/', { body: JSON.stringify(snapshot), keepalive });
	}
};
