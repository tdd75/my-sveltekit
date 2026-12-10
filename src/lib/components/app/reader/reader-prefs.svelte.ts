import { fileService, type StoredFile } from '#lib/services/file.js';

export type ReaderTheme = 'light' | 'sepia' | 'dark' | 'black';
export type ReaderFont =
	'serif' | 'literata' | 'lora' | 'merriweather' | 'garamond' | 'sans' | 'inter';
export type ReaderBackdrop = 'none' | 'paper' | 'linen' | 'vignette' | 'dusk' | 'photo';
export type ReaderMode = 'paged' | 'double' | 'scroll';

/** Narrowest reading area that shows two pages in the double mode; narrower ones show one. */
export const SPREAD_MIN_WIDTH = 800;

/** One entry of a book's table of contents, for EPUB and PDF alike. */
export interface TocItem {
	key: string;
	label: string;
	go: () => void;
	subitems: TocItem[];
}

export const READER_THEMES: Record<ReaderTheme, { background: string; color: string }> = {
	light: { background: '#ffffff', color: '#1f1f1f' },
	sepia: { background: '#f4ecd8', color: '#5b4636' },
	dark: { background: '#121212', color: '#d4d4d4' },
	// Pure black so OLED screens switch the pixels off.
	black: { background: '#000000', color: '#dcdcdc' }
};

/** Bundled book fonts (see reader-fonts.ts); `label` is the font's own name, shown as is. */
export const READER_FONTS: Record<ReaderFont, { family: string; label?: string }> = {
	serif: { family: 'Georgia, "Times New Roman", serif' },
	literata: { family: '"Literata Variable", Georgia, serif', label: 'Literata' },
	lora: { family: '"Lora Variable", Georgia, serif', label: 'Lora' },
	merriweather: { family: '"Merriweather Variable", Georgia, serif', label: 'Merriweather' },
	garamond: { family: '"EB Garamond Variable", Georgia, serif', label: 'EB Garamond' },
	sans: { family: 'system-ui, -apple-system, "Segoe UI", sans-serif' },
	inter: { family: '"Inter Variable", system-ui, sans-serif', label: 'Inter' }
};

export const TEXT_COLORS = ['#1f1f1f', '#5b4636', '#3a4a3a', '#d4d4d4', '#ffffff', '#f0d9a8'];
export const BACKGROUND_COLORS = ['#ffffff', '#f4ecd8', '#e6efe0', '#2b2b2b', '#121212', '#000000'];

const GRAIN = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='240' height='240'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='3' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 0.45 0 0 0 0 0.38 0 0 0 0 0.3 0 0 0 0.16 0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E")`;

/** Textures laid over the background color, so they suit light and dark colors alike. */
export const READER_BACKDROPS: Record<Exclude<ReaderBackdrop, 'none' | 'photo'>, string> = {
	paper: GRAIN,
	linen:
		'repeating-linear-gradient(0deg, rgb(128 128 128 / 0.07) 0 1px, transparent 1px 4px), repeating-linear-gradient(90deg, rgb(128 128 128 / 0.07) 0 1px, transparent 1px 4px)',
	vignette: 'radial-gradient(ellipse at center, transparent 55%, rgb(0 0 0 / 0.28))',
	dusk: 'linear-gradient(160deg, rgb(255 170 120 / 0.2), rgb(90 80 200 / 0.2))'
};

const KEY = 'reader.prefs';

/** Reading settings shared by every document, kept on this device. */
class ReaderPrefs {
	theme = $state<ReaderTheme | 'custom'>('light');
	color = $state(READER_THEMES.light.color);
	background = $state(READER_THEMES.light.background);
	backdrop = $state<ReaderBackdrop>('none');
	// A photo from the user's library; its link expires, so only the id is kept.
	backdropFileId = $state<number | null>(null);
	/** Fresh link to that photo, fetched each visit. */
	photoUrl = $state<string | null>(null);
	font = $state<ReaderFont>('serif');
	/** In px, for books and plain text. */
	fontSize = $state(18);
	mode = $state<ReaderMode>('paged');

	load() {
		try {
			const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}');
			const theme: ReaderTheme =
				saved.theme in READER_THEMES
					? saved.theme
					: document.documentElement.classList.contains('dark')
						? 'dark'
						: 'light';
			this.setTheme(theme, false);
			if (saved.theme === 'custom') this.theme = 'custom';
			if (typeof saved.color === 'string') this.color = saved.color;
			if (typeof saved.background === 'string') this.background = saved.background;
			if (saved.backdrop === 'photo' && typeof saved.backdropFileId === 'number') {
				this.backdrop = 'photo';
				this.backdropFileId = saved.backdropFileId;
			} else if (saved.backdrop in READER_BACKDROPS) this.backdrop = saved.backdrop;
			if (saved.font in READER_FONTS) this.font = saved.font;
			if (typeof saved.fontPx === 'number') this.fontSize = saved.fontPx;
			// Older settings kept a percentage of the 18px default.
			else if (typeof saved.fontSize === 'number')
				this.fontSize = Math.round((18 * saved.fontSize) / 100);
			if (['paged', 'double', 'scroll'].includes(saved.mode)) this.mode = saved.mode;
		} catch {
			// storage unavailable
		}
	}

	save() {
		try {
			localStorage.setItem(
				KEY,
				JSON.stringify({
					theme: this.theme,
					color: this.color,
					background: this.background,
					backdrop: this.backdrop,
					backdropFileId: this.backdropFileId,
					font: this.font,
					fontPx: this.fontSize,
					mode: this.mode
				})
			);
		} catch {
			// storage unavailable
		}
	}

	/** Picks a preset pair of colors. */
	setTheme(theme: ReaderTheme, save = true) {
		this.theme = theme;
		this.color = READER_THEMES[theme].color;
		this.background = READER_THEMES[theme].background;
		if (save) this.save();
	}

	setColors(colors: { color?: string; background?: string }) {
		this.color = colors.color ?? this.color;
		this.background = colors.background ?? this.background;
		const preset = Object.entries(READER_THEMES).find(
			([, pair]) => pair.color === this.color && pair.background === this.background
		);
		this.theme = preset ? (preset[0] as ReaderTheme) : 'custom';
		this.save();
	}

	setBackdrop(backdrop: ReaderBackdrop, photo: StoredFile | null = null) {
		this.backdrop = backdrop;
		this.backdropFileId = photo?.id ?? null;
		this.photoUrl = photo?.preview_url ?? null;
		this.save();
	}

	/** Fetches a new link for the chosen photo; drops it when the photo is gone. */
	async loadPhoto() {
		if (this.backdrop !== 'photo' || this.backdropFileId === null) return;
		try {
			this.photoUrl = (await fileService.get(this.backdropFileId)).preview_url ?? null;
		} catch {
			this.setBackdrop('none');
		}
	}

	/** PDFs keep their own colors only on the plain light look. */
	get recolorsPdf() {
		return this.theme !== 'light' || this.backdrop !== 'none';
	}

	resize(step: number) {
		this.fontSize = Math.min(40, Math.max(12, this.fontSize + step));
		this.save();
	}
}

export const readerPrefs = new ReaderPrefs();

/** Reads a typed hex color (`#1f1f1f`, `1f1f1f` or `#fff`) as `#rrggbb`, or null if it isn't one. */
export function parseHex(input: string): string | null {
	const hex = input.trim().replace(/^#/, '').toLowerCase();
	if (/^[0-9a-f]{6}$/.test(hex)) return `#${hex}`;
	if (/^[0-9a-f]{3}$/.test(hex)) return `#${[...hex].map((digit) => digit + digit).join('')}`;
	return null;
}

/** Where the user stopped in a document: an EPUB location or a scroll ratio. */
export function savedPosition(id: number): string | null {
	try {
		return localStorage.getItem(`reader.position.${id}`);
	} catch {
		return null;
	}
}

export function savePosition(id: number, position: string) {
	try {
		localStorage.setItem(`reader.position.${id}`, position);
	} catch {
		// storage unavailable
	}
}

const RECENT_KEY = 'reader.recent';
const RECENT_MAX = 12;

/** Documents opened in the reader on this device, most recent first. */
export function recentReads(): number[] {
	try {
		const ids = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]');
		return Array.isArray(ids) ? ids.filter((id) => typeof id === 'number') : [];
	} catch {
		return [];
	}
}

export function markRead(id: number) {
	try {
		const ids = [id, ...recentReads().filter((other) => other !== id)].slice(0, RECENT_MAX);
		localStorage.setItem(RECENT_KEY, JSON.stringify(ids));
	} catch {
		// storage unavailable
	}
}

export function forgetRead(id: number) {
	try {
		localStorage.setItem(RECENT_KEY, JSON.stringify(recentReads().filter((other) => other !== id)));
	} catch {
		// storage unavailable
	}
}
