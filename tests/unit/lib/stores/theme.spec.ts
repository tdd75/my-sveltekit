import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('$app/env', () => ({ browser: true }));

const storage = new Map<string, string>();
const classes = new Set<string>();

beforeEach(() => {
	storage.clear();
	classes.clear();
	vi.resetModules();
	vi.stubGlobal('localStorage', {
		getItem: (key: string) => storage.get(key) ?? null,
		setItem: (key: string, value: string) => storage.set(key, value),
		removeItem: (key: string) => storage.delete(key)
	});
	vi.stubGlobal('window', {
		matchMedia: () => ({ matches: true, addEventListener: () => {} })
	});
	vi.stubGlobal('document', {
		documentElement: {
			classList: {
				toggle: (name: string, on: boolean) => (on ? classes.add(name) : classes.delete(name))
			}
		}
	});
});

describe('themeStore', () => {
	it('follows the system by default and stores explicit choices', async () => {
		const { themeStore } = await import('#lib/stores/theme.svelte.js');
		expect(themeStore.mode).toBe('system');
		expect(themeStore.theme).toBe('dark');
		expect(classes.has('dark')).toBe(true);

		themeStore.setMode('light');
		expect(storage.get('theme')).toBe('light');
		expect(classes.has('dark')).toBe(false);

		themeStore.setMode('system');
		expect(storage.has('theme')).toBe(false);
		expect(classes.has('dark')).toBe(true);
	});
});
