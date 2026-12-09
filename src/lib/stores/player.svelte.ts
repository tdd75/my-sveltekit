import { browser } from '$app/env';
import { MediaQuery } from 'svelte/reactivity';
import { fileService, type StoredFile } from '#lib/services/file.js';
import { nextIndex, previousIndex, samePlayback, type Repeat } from '#lib/playlist.js';
import { playerService, type PlayerSnapshot, type SavedPlayer } from '#lib/services/player.js';

export function titleOf(file: StoredFile) {
	return file.name.replace(/\.[^.]+$/, '');
}

/** Music and video playback that keeps going while the user moves between pages. */
class PlayerStore {
	audio = $state<HTMLAudioElement>();
	queue = $state<StoredFile[]>([]);
	current = $state(-1);
	playing = $state(false);
	time = $state(0);
	duration = $state(0);
	volume = $state(1);
	muted = $state(false);
	shuffle = $state(false);
	repeat = $state<Repeat>('off');
	playError = $state(false);
	/** On wide screens the bar can open into a player docked to the right of the page. */
	expanded = $state(false);
	/** The bar only shows on the music page; elsewhere music keeps playing in the background. */
	onMusicPage = $state(false);
	/** Decides the next shuffled track ahead of time, so a swipe can show it before it plays. */
	private seed = $state(Math.random());
	private wide = new MediaQuery('min-width: 768px');
	/** Saving waits until the saved state has been loaded, so a blank start never overwrites it. */
	private synced = false;
	private saveTimer: ReturnType<typeof setTimeout> | undefined;
	private lastSaved = '';
	private retried = false;

	videos = $state<StoredFile[]>([]);
	video = $state<StoredFile | null>(null);
	/** `mini` is the small corner player shown while browsing other pages. */
	videoMode = $state<'full' | 'mini'>('full');
	videoTime = $state(0);
	videoPaused = $state(false);
	videoError = $state(false);

	constructor() {
		if (!browser) return;
		const saved = localStorage.getItem('media-volume');
		const value = saved === null ? NaN : Number(saved);
		if (value >= 0 && value <= 1) this.volume = value;
	}

	get track() {
		return this.queue[this.current] ?? null;
	}

	/** Where a manual skip forward lands; null when there is nowhere else to go. */
	get upNext() {
		const index = nextIndex(
			this.current,
			this.queue.length,
			{ shuffle: this.shuffle, repeat: 'all' },
			false,
			() => this.seed
		);
		return index === null || index === this.current ? null : (this.queue[index] ?? null);
	}

	get before() {
		const index = previousIndex(this.current, this.queue.length);
		return index === this.current ? null : (this.queue[index] ?? null);
	}

	get barVisible() {
		return this.onMusicPage && this.track !== null;
	}

	get docked() {
		return this.expanded && this.wide.current && this.barVisible;
	}

	get videoIndex() {
		const id = this.video?.id;
		return this.videos.findIndex((item) => item.id === id);
	}

	playTrack(list: StoredFile[], index: number) {
		this.queue = list;
		this.start(index);
	}

	start(index: number) {
		this.current = index;
		this.seed = Math.random();
		this.time = 0;
		this.duration = 0;
		this.playError = false;
		this.retried = false;
		const file = this.queue[index];
		this.pauseVideo();
		if (!this.audio || !file?.preview_url) return;
		this.audio.src = file.preview_url;
		this.audio.play().catch(() => {});
		this.updateMediaSession(file);
	}

	toggle = () => {
		if (!this.audio || !this.track) return;
		if (this.audio.paused) {
			this.pauseVideo();
			this.audio.play().catch(() => {});
		} else this.audio.pause();
	};

	next = (ended = false) => {
		const index = nextIndex(
			this.current,
			this.queue.length,
			{ shuffle: this.shuffle, repeat: this.repeat },
			ended,
			() => this.seed
		);
		if (index === null) {
			this.playing = false;
		} else if (index === this.current && this.audio) {
			this.audio.currentTime = 0;
			this.audio.play().catch(() => {});
		} else this.start(index);
	};

	previous = () => {
		if (!this.audio) return;
		// Like most players: restart the track unless it just began.
		if (this.audio.currentTime > 3) this.audio.currentTime = 0;
		else this.start(previousIndex(this.current, this.queue.length));
	};

	/** Always the previous track, unlike `previous` which first restarts the current one. */
	skipBack = () => {
		this.start(previousIndex(this.current, this.queue.length));
	};

	cycleRepeat() {
		this.repeat = this.repeat === 'off' ? 'all' : this.repeat === 'all' ? 'one' : 'off';
	}

	snapshot(): PlayerSnapshot {
		const playing = this.queue.length > 0;
		return {
			queue: this.queue.map((file) => file.id),
			current: playing ? Math.max(0, this.current) : 0,
			position: playing ? Math.round((this.audio?.currentTime ?? this.time) * 10) / 10 : 0,
			shuffle: this.shuffle,
			repeat: this.repeat
		};
	}

	/** Loads where the user left off, here or on another device. */
	async restore() {
		try {
			const saved = await playerService.get();
			// Something started playing while this loaded; keep it rather than jump back.
			if (!this.track) this.apply(saved);
		} catch {
			// Playing still works; it just starts fresh.
		}
		this.synced = true;
	}

	/** Picks up playback moved on from another device, unless this one is playing. */
	async refresh() {
		if (!this.synced || this.playing) return;
		const saved = await playerService.get().catch(() => null);
		if (!saved || this.playing) return;
		const remote = { ...saved, queue: saved.queue.map((file) => file.id) };
		if (!samePlayback(remote, this.snapshot())) this.apply(saved);
	}

	scheduleSave(delay = 1000) {
		if (!this.synced) return;
		clearTimeout(this.saveTimer);
		this.saveTimer = setTimeout(() => this.save(), delay);
	}

	save(keepalive = false) {
		if (!this.synced) return;
		clearTimeout(this.saveTimer);
		const snapshot = this.snapshot();
		const key = JSON.stringify(snapshot);
		if (key === this.lastSaved) return;
		this.lastSaved = key;
		playerService.save(snapshot, keepalive).catch(() => (this.lastSaved = ''));
	}

	/** Stops without touching the saved state, e.g. on sign-out. */
	detach() {
		clearTimeout(this.saveTimer);
		this.synced = false;
		this.stopMusic();
		this.lastSaved = '';
	}

	// Loads the track paused at the saved spot; browsers only allow playing after a user gesture.
	private apply(saved: SavedPlayer) {
		this.shuffle = saved.shuffle;
		this.repeat = saved.repeat;
		this.queue = saved.queue;
		const file = saved.queue[saved.current];
		if (!file?.preview_url) {
			this.audio?.pause();
			this.audio?.removeAttribute('src');
			this.current = -1;
		} else {
			this.audio?.pause();
			this.current = saved.current;
			this.time = saved.position;
			this.duration = 0;
			this.playError = false;
			this.retried = false;
			if (this.audio) this.audio.src = `${file.preview_url}#t=${saved.position}`;
			this.updateMediaSession(file);
		}
		this.lastSaved = JSON.stringify(this.snapshot());
	}

	stopMusic() {
		this.audio?.pause();
		this.audio?.removeAttribute('src');
		this.queue = [];
		this.current = -1;
		this.playing = false;
		this.expanded = false;
		if (browser && 'mediaSession' in navigator) navigator.mediaSession.metadata = null;
	}

	// Preview links expire after an hour, so fetch a fresh one once before giving up.
	async recoverAudio() {
		const file = this.track;
		const audio = this.audio;
		if (!file || !audio || !audio.getAttribute('src')) return;
		if (this.retried) {
			this.playError = true;
			this.playing = false;
			return;
		}
		this.retried = true;
		try {
			const fresh = await fileService.get(file.id);
			if (this.track?.id !== file.id || !fresh.preview_url) return;
			this.queue[this.current] = { ...file, preview_url: fresh.preview_url };
			const at = this.time;
			audio.src = fresh.preview_url;
			audio.currentTime = at;
			await audio.play();
		} catch {
			this.playError = true;
		}
	}

	openVideo(list: StoredFile[], file: StoredFile) {
		this.audio?.pause();
		this.videos = list;
		this.showVideo(file);
		this.videoMode = 'full';
	}

	stepVideo(offset: number) {
		const file = this.videos[this.videoIndex + offset];
		if (file) this.showVideo(file);
	}

	closeVideo() {
		this.video = null;
	}

	async recoverVideo() {
		const file = this.video;
		if (!file || this.videoError) return;
		this.videoError = true;
		const fresh = await fileService.get(file.id).catch(() => null);
		if (
			this.video?.id === file.id &&
			fresh?.preview_url &&
			fresh.preview_url !== file.preview_url
		) {
			this.videoError = false;
			this.video = { ...file, preview_url: fresh.preview_url };
		}
	}

	private pauseVideo() {
		document.querySelectorAll<HTMLVideoElement>('video[data-player]').forEach((v) => v.pause());
	}

	private showVideo(file: StoredFile) {
		this.videoError = false;
		this.videoTime = 0;
		this.videoPaused = false;
		this.video = file;
	}

	private updateMediaSession(file: StoredFile) {
		if (!('mediaSession' in navigator)) return;
		navigator.mediaSession.metadata = new MediaMetadata({ title: titleOf(file) });
		navigator.mediaSession.setActionHandler('play', this.toggle);
		navigator.mediaSession.setActionHandler('pause', this.toggle);
		navigator.mediaSession.setActionHandler('nexttrack', () => this.next());
		navigator.mediaSession.setActionHandler('previoustrack', this.previous);
	}
}

export const player = new PlayerStore();
