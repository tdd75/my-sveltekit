import { browser } from '$app/env';

export type Platform = 'ios' | 'android' | 'desktop';

interface InstallPromptEvent extends Event {
	prompt: () => Promise<void>;
	userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function detectPlatform(userAgent: string, touchPoints: number): Platform {
	// iPads ask for the desktop site and say Macintosh; only their touch screen tells them apart.
	if (/iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && touchPoints > 1))
		return 'ios';
	if (/Android/.test(userAgent)) return 'android';
	return 'desktop';
}

/** Whether the app runs installed and how this device installs it. */
class InstallState {
	standalone = $state(false);
	platform = $state<Platform>('desktop');
	/** Chromium's own install dialog, offered once the browser deems the app installable. */
	private deferred = $state<InstallPromptEvent | null>(null);
	private started = false;

	get canPrompt() {
		return this.deferred !== null;
	}

	init() {
		if (!browser || this.started) return;
		this.started = true;
		this.platform = detectPlatform(navigator.userAgent, navigator.maxTouchPoints);
		const media = matchMedia('(display-mode: standalone)');
		const update = () =>
			(this.standalone =
				media.matches || (navigator as Navigator & { standalone?: boolean }).standalone === true);
		update();
		media.addEventListener('change', update);
		addEventListener('beforeinstallprompt', (event) => {
			event.preventDefault();
			this.deferred = event as InstallPromptEvent;
		});
		addEventListener('appinstalled', () => {
			this.deferred = null;
			this.standalone = true;
		});
	}

	async prompt() {
		const event = this.deferred;
		if (!event) return false;
		this.deferred = null;
		await event.prompt();
		return (await event.userChoice).outcome === 'accepted';
	}
}

export const install = new InstallState();
