import { VIDEO_SPEEDS } from './video-seek.js';

// How videos are watched on this browser, kept for every video opened later.
export type Fit = 'contain' | 'cover' | 'fill';

export interface VideoSettings {
	volume: number;
	brightness: number;
	speed: number;
	fit: Fit;
	/** The picture turned inside the player, where the screen itself can't turn. */
	turned: boolean;
	/** The way a phone turns in full screen. */
	orientation: 'landscape' | 'portrait';
}

const KEY = 'video-settings';
const FITS: Fit[] = ['contain', 'cover', 'fill'];

export const DEFAULT_VIDEO_SETTINGS: VideoSettings = {
	volume: 1,
	brightness: 1,
	speed: 1,
	fit: 'contain',
	turned: false,
	orientation: 'landscape'
};

const inRange = (value: unknown, min: number, max: number): value is number =>
	typeof value === 'number' && value >= min && value <= max;

/** Reads saved settings, keeping the default for anything missing or out of range. */
export function parseVideoSettings(raw: string | null): VideoSettings {
	let saved: Partial<Record<keyof VideoSettings, unknown>> = {};
	try {
		saved = JSON.parse(raw ?? '{}') ?? {};
	} catch {
		// corrupt; start from the defaults
	}
	const settings = { ...DEFAULT_VIDEO_SETTINGS };
	if (inRange(saved.volume, 0, 1)) settings.volume = saved.volume;
	if (inRange(saved.brightness, 0.2, 1)) settings.brightness = saved.brightness;
	if (VIDEO_SPEEDS.includes(saved.speed as number)) settings.speed = saved.speed as number;
	if (FITS.includes(saved.fit as Fit)) settings.fit = saved.fit as Fit;
	if (typeof saved.turned === 'boolean') settings.turned = saved.turned;
	if (saved.orientation === 'portrait') settings.orientation = 'portrait';
	return settings;
}

export function loadVideoSettings(): VideoSettings {
	if (typeof localStorage === 'undefined') return { ...DEFAULT_VIDEO_SETTINGS };
	return parseVideoSettings(localStorage.getItem(KEY));
}

export function saveVideoSettings(settings: VideoSettings) {
	try {
		localStorage.setItem(KEY, JSON.stringify(settings));
	} catch {
		// private mode or full; settings last for this visit only
	}
}
