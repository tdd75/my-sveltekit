export type ReaderTheme = 'light' | 'sepia' | 'dark';
export type ReaderFont = 'serif' | 'sans';
export type ReaderMode = 'paged' | 'scroll';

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
	dark: { background: '#121212', color: '#d4d4d4' }
};

export const READER_FONTS: Record<ReaderFont, string> = {
	serif: 'Georgia, "Times New Roman", serif',
	sans: 'system-ui, -apple-system, "Segoe UI", sans-serif'
};

const KEY = 'reader.prefs';

/** Reading settings shared by every document, kept on this device. */
class ReaderPrefs {
	theme = $state<ReaderTheme>('light');
	font = $state<ReaderFont>('serif');
	fontSize = $state(100);
	mode = $state<ReaderMode>('paged');

	load() {
		try {
			const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}');
			if (saved.theme in READER_THEMES) this.theme = saved.theme;
			else this.theme = document.documentElement.classList.contains('dark') ? 'dark' : 'light';
			if (saved.font in READER_FONTS) this.font = saved.font;
			if (typeof saved.fontSize === 'number') this.fontSize = saved.fontSize;
			if (saved.mode === 'paged' || saved.mode === 'scroll') this.mode = saved.mode;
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
					font: this.font,
					fontSize: this.fontSize,
					mode: this.mode
				})
			);
		} catch {
			// storage unavailable
		}
	}

	resize(step: number) {
		this.fontSize = Math.min(200, Math.max(70, this.fontSize + step));
		this.save();
	}
}

export const readerPrefs = new ReaderPrefs();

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
