import { SvelteSet } from 'svelte/reactivity';
import { playlistService } from '#lib/services/playlist.js';

/** Liked tracks, loaded once so hearts show without asking per track. */
class LikesStore {
	ids = new SvelteSet<number>();
	/** Bumped on every change, so open liked-playlist views can reload. */
	version = $state(0);
	private loaded = false;

	async load() {
		if (this.loaded) return;
		this.loaded = true;
		try {
			const ids = await playlistService.likes();
			this.ids.clear();
			ids.forEach((id) => this.ids.add(id));
		} catch {
			this.loaded = false;
		}
	}

	has(id: number) {
		return this.ids.has(id);
	}

	/** Flips the heart right away and puts it back if saving fails. */
	async toggle(id: number) {
		const liked = this.ids.has(id);
		if (liked) this.ids.delete(id);
		else this.ids.add(id);
		try {
			await (liked ? playlistService.unlike(id) : playlistService.like(id));
			this.version++;
		} catch {
			if (liked) this.ids.add(id);
			else this.ids.delete(id);
		}
	}

	/** Drops a deleted file without asking the server, which already forgot it. */
	forget(id: number) {
		this.ids.delete(id);
	}

	clear() {
		this.ids.clear();
		this.loaded = false;
	}
}

export const likes = new LikesStore();
