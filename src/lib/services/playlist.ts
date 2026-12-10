import * as m from '#lib/paraglide/messages.js';

import { apiClient } from './api-client';
import type { StoredFile } from './file';

/** Shelves, albums and collections each get their own pages; the rest are music playlists. */
export type LibraryKind = 'shelf' | 'album' | 'collection';
export type PlaylistKind = 'liked' | 'custom' | LibraryKind;

export interface Playlist {
	id: number;
	/** The liked playlist's name comes from the server in the user's language. */
	name: string;
	kind: PlaylistKind;
	track_count: number;
	created_at: string;
	/** Shelves, albums and collections in their list: the latest added files, newest first. */
	recent?: StoredFile[];
}

export interface TrackList {
	items: StoredFile[];
	count: number;
}

async function json<T>(response: Response): Promise<T> {
	if (!response.ok) {
		const error = await response.json().catch(() => ({}));
		throw new Error(error.message || m['media.playlist_failed']({}));
	}
	return response.json();
}

async function ok(response: Response) {
	if (!response.ok) await json(response);
}

export const playlistService = {
	/** Music playlists, or the shelves, albums or collections of `kind`. */
	async list(kind?: LibraryKind): Promise<Playlist[]> {
		const query = kind ? `?kind=${kind}` : '';
		return (await json<{ items: Playlist[] }>(await apiClient.get(`/api/v1/playlist/${query}`)))
			.items;
	},

	async create(name: string, kind: 'custom' | LibraryKind = 'custom'): Promise<Playlist> {
		return json(
			await apiClient.post('/api/v1/playlist/', { body: JSON.stringify({ name, kind }) })
		);
	},

	async get(id: number): Promise<Playlist> {
		return json(await apiClient.get(`/api/v1/playlist/${id}/`));
	},

	async rename(id: number, name: string): Promise<Playlist> {
		return json(await apiClient.put(`/api/v1/playlist/${id}/`, { body: JSON.stringify({ name }) }));
	},

	async remove(id: number) {
		await ok(await apiClient.delete(`/api/v1/playlist/${id}/`));
	},

	async tracks(id: number, page: number, pageSize: number): Promise<TrackList> {
		const params = new URLSearchParams({ page: String(page), page_size: String(pageSize) });
		return json(await apiClient.get(`/api/v1/playlist/${id}/track/?${params}`));
	},

	async addTracks(id: number, fileIds: number[]): Promise<Playlist> {
		return json(
			await apiClient.post(`/api/v1/playlist/${id}/track/`, {
				body: JSON.stringify({ file_ids: fileIds })
			})
		);
	},

	async removeTrack(id: number, fileId: number) {
		await ok(await apiClient.delete(`/api/v1/playlist/${id}/track/${fileId}/`));
	},

	async likes(): Promise<number[]> {
		return (await json<{ file_ids: number[] }>(await apiClient.get('/api/v1/like/'))).file_ids;
	},

	async like(fileId: number) {
		await ok(await apiClient.put(`/api/v1/like/${fileId}/`));
	},

	async unlike(fileId: number) {
		await ok(await apiClient.delete(`/api/v1/like/${fileId}/`));
	}
};
