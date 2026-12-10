import literata from '@fontsource-variable/literata/index.css?inline';
import lora from '@fontsource-variable/lora/index.css?inline';
import merriweather from '@fontsource-variable/merriweather/index.css?inline';
import garamond from '@fontsource-variable/eb-garamond/index.css?inline';
import inter from '@fontsource-variable/inter/index.css?inline';

// Absolute links, since a book's frame may not resolve paths against this site.
const css = [literata, lora, merriweather, garamond, inter]
	.join('\n')
	.replace(/url\((['"]?)\//g, `url($1${location.origin}/`);

/** Declares the book fonts in a document; each file only downloads once the font is used. */
export function installFonts(doc: Document) {
	if (doc.getElementById('reader-fonts')) return;
	const style = doc.createElement('style');
	style.id = 'reader-fonts';
	style.textContent = css;
	doc.head.appendChild(style);
}
