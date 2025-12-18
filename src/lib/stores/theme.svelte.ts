import { browser } from '$app/env';

export type ThemeMode = 'light' | 'dark' | 'system';

// `system` is stored as no key, which the inline script in app.html also understands.
class ThemeStore {
	private _mode = $state<ThemeMode>('system');
	private _systemDark = $state(false);

	constructor() {
		if (!browser) return;
		const stored = localStorage.getItem('theme');
		if (stored === 'light' || stored === 'dark') this._mode = stored;
		const query = window.matchMedia('(prefers-color-scheme: dark)');
		this._systemDark = query.matches;
		query.addEventListener('change', (event) => {
			this._systemDark = event.matches;
			this.apply();
		});
		this.apply();
	}

	get mode() {
		return this._mode;
	}

	/** The theme actually shown. */
	get theme(): 'light' | 'dark' {
		if (this._mode === 'system') return this._systemDark ? 'dark' : 'light';
		return this._mode;
	}

	setMode(mode: ThemeMode) {
		this._mode = mode;
		if (!browser) return;
		if (mode === 'system') localStorage.removeItem('theme');
		else localStorage.setItem('theme', mode);
		this.apply();
	}

	private apply() {
		document.documentElement.classList.toggle('dark', this.theme === 'dark');
	}
}

export const themeStore = new ThemeStore();
