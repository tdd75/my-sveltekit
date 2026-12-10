// Chrome's on-device Translator and LanguageDetector APIs (Chrome 138+ on desktop).
type Availability = 'unavailable' | 'downloadable' | 'downloading' | 'available';
type Monitor = {
	addEventListener: (
		type: 'downloadprogress',
		listener: (event: { loaded: number }) => void
	) => void;
};
type Pair = { sourceLanguage: string; targetLanguage: string };
type TranslatorApi = {
	availability: (pair: Pair) => Promise<Availability>;
	create: (
		options: Pair & { monitor?: (monitor: Monitor) => void }
	) => Promise<{ translate: (text: string) => Promise<string> }>;
};
type DetectorApi = {
	create: () => Promise<{
		detect: (text: string) => Promise<{ detectedLanguage: string; confidence: number }[]>;
	}>;
};
type Translator = Awaited<ReturnType<TranslatorApi['create']>>;
type Detector = Awaited<ReturnType<DetectorApi['create']>>;

/** Languages offered as translation targets. */
export const TARGET_LANGUAGES = ['vi', 'en', 'zh', 'ja', 'ko', 'fr', 'de', 'es', 'ru', 'th'];

const apis = globalThis as unknown as {
	Translator?: TranslatorApi;
	LanguageDetector?: DetectorApi;
};

const translators = new Map<string, Promise<Translator>>();
let detector: Promise<Detector> | null = null;

const base = (language: string) => language.split('-')[0];

/**
 * Translates line by line, each in the language it was written in, so mixed text comes out right;
 * lines already in the target language stay as they are.
 */
export async function translate(
	text: string,
	target: string,
	onDownload: (fraction: number) => void
): Promise<string> {
	const api = apis.Translator;
	if (!api) throw new Error('Translator API unavailable');
	const output: string[] = [];
	for (const line of paragraphs(text)) {
		const source = (await detect(line)) ?? 'en';
		if (base(source) === base(target)) {
			output.push(line);
			continue;
		}
		const pair = { sourceLanguage: source, targetLanguage: target };
		if ((await api.availability(pair)) === 'unavailable') {
			output.push(line);
			continue;
		}
		const key = `${source}:${target}`;
		let translator = translators.get(key);
		if (!translator) {
			translator = api.create({
				...pair,
				monitor: (monitor) =>
					monitor.addEventListener('downloadprogress', (event) => onDownload(event.loaded))
			});
			translators.set(key, translator);
			translator.catch(() => translators.delete(key));
		}
		output.push(await (await translator).translate(line));
	}
	return output.join('\n');
}

/**
 * Rejoins lines a PDF or a narrow column broke mid-sentence, so each piece sent off is a whole
 * paragraph or list item: a piece ends after sentence punctuation or before a bullet.
 */
export function paragraphs(text: string): string[] {
	const out: string[] = [];
	let current = '';
	for (const raw of text.split('\n')) {
		const line = raw.trim();
		if (!line) {
			if (current) out.push(current);
			current = '';
		} else if (current && (/[.!?:;…。！？"”」)]$/.test(current) || BULLET.test(line))) {
			out.push(current);
			current = line;
		} else if (/\p{L}-$/u.test(current) && /^\p{Ll}/u.test(line)) {
			current = current.slice(0, -1) + line;
		} else {
			current = current ? `${current} ${line}` : line;
		}
	}
	if (current) out.push(current);
	return out;
}

const BULLET = /^([•·▪‣◦*–-]|\d+[.)])(\s|$)/;

async function detect(text: string): Promise<string | null> {
	const api = apis.LanguageDetector;
	if (!api) return null;
	try {
		detector ??= api.create();
		const [best] = await (await detector).detect(text);
		return best && best.confidence > 0.5 && best.detectedLanguage !== 'und'
			? best.detectedLanguage
			: null;
	} catch {
		detector = null;
		return null;
	}
}
