import { describe, expect, test } from 'vitest';
import { extensionGroup, groupExtensions } from '#lib/file-types.js';

describe('file types', () => {
	test('sorts extensions into kinds', () => {
		expect(extensionGroup('PDF')).toBe('documents');
		expect(extensionGroup('ttf')).toBe('other');
		expect(groupExtensions(['mp3', 'pdf', 'jpg', 'ttf', 'png'])).toEqual([
			['documents', ['pdf']],
			['photos', ['jpg', 'png']],
			['music', ['mp3']],
			['other', ['ttf']]
		]);
	});
});
