import { describe, expect, test, vi } from 'vitest';

vi.mock('#lib/services/file.js', () => ({ fileService: { get: vi.fn() } }));

const { readerPrefs } = await import('#lib/components/app/reader/reader-prefs.svelte.js');

describe('readerPrefs', { concurrent: false }, () => {
	test('a preset sets both colors and keeps PDFs as printed only when light', () => {
		readerPrefs.setTheme('light', false);
		expect(readerPrefs.recolorsPdf).toBe(false);

		readerPrefs.setTheme('black', false);
		expect(readerPrefs.color).toBe('#dcdcdc');
		expect(readerPrefs.background).toBe('#000000');
		expect(readerPrefs.recolorsPdf).toBe(true);
	});

	test('own colors become custom until they match a preset again', () => {
		readerPrefs.setTheme('light', false);
		readerPrefs.setColors({ color: '#ffffff' });
		expect(readerPrefs.theme).toBe('custom');

		readerPrefs.setColors({ color: '#dcdcdc', background: '#000000' });
		expect(readerPrefs.theme).toBe('black');
	});

	test('a backdrop on the light look still recolors PDFs', () => {
		readerPrefs.setTheme('light', false);
		readerPrefs.setBackdrop('paper');
		expect(readerPrefs.recolorsPdf).toBe(true);
		readerPrefs.setBackdrop('none');
	});

	test('font size moves in whole pixels within readable bounds', () => {
		readerPrefs.fontSize = 39;
		readerPrefs.resize(1);
		readerPrefs.resize(1);
		expect(readerPrefs.fontSize).toBe(40);
		readerPrefs.fontSize = 12;
		readerPrefs.resize(-1);
		expect(readerPrefs.fontSize).toBe(12);
	});

	test('reads typed hex colors', async () => {
		const { parseHex } = await import('#lib/components/app/reader/reader-prefs.svelte.js');
		expect(parseHex('#1F1F1F')).toBe('#1f1f1f');
		expect(parseHex('fff')).toBe('#ffffff');
		expect(parseHex('#12345')).toBeNull();
	});
});
