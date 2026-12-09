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

export const playerService = {
	async get(): Promise<SavedPlayer> {
		const response = await apiClient.get('/api/v1/player/');
		if (!response.ok) throw new Error(`player ${response.status}`);
		return response.json();
	},

	/** `keepalive` lets the save finish while the page is closing. */
	async save(snapshot: PlayerSnapshot, keepalive = false): Promise<void> {
		await apiClient.put('/api/v1/player/', { body: JSON.stringify(snapshot), keepalive });
	}
};
