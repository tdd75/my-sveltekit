import { afterEach, describe, expect, test, vi } from 'vitest';

// Fresh module each time: it caches translators and the language detector.
async function load() {
	vi.resetModules();
	return await import('#lib/components/app/reader/translate.js');
}

/** Detects French for text starting with "fr:", Vietnamese for "vi:". */
function install() {
	const create = vi.fn(async ({ targetLanguage }: { targetLanguage: string }) => ({
		translate: async (text: string) => `${text} -> ${targetLanguage}`
	}));
	vi.stubGlobal('Translator', { availability: async () => 'available', create });
	vi.stubGlobal('LanguageDetector', {
		create: async () => ({
			detect: async (text: string) => [{ detectedLanguage: text.slice(0, 2), confidence: 0.9 }]
		})
	});
	return create;
}

describe('translate', { concurrent: false }, () => {
	afterEach(() => vi.unstubAllGlobals());

	test('translates each paragraph from its own language and reuses translators', async () => {
		const create = install();
		const { translate } = await load();
		const text = 'fr: bonjour.\nvi: xin chào.\nfr: merci.';
		expect(await translate(text, 'vi', () => {})).toBe(
			'fr: bonjour. -> vi\nvi: xin chào.\nfr: merci. -> vi'
		);
		expect(create).toHaveBeenCalledTimes(1);
	});

	test('fails when the browser has no Translator API', async () => {
		const { translate } = await load();
		await expect(translate('hello', 'vi', () => {})).rejects.toThrow();
	});

	test('rejoins lines broken mid-sentence and splits list items', async () => {
		const { paragraphs } = await load();
		expect(
			paragraphs('Tools are used for a num-\nber of reasons:\n•\nThey grow\nfast.\nDone')
		).toEqual(['Tools are used for a number of reasons:', '• They grow fast.', 'Done']);
	});
});
