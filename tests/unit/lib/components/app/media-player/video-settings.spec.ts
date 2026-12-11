import { describe, expect, test } from 'vitest';
import {
	DEFAULT_VIDEO_SETTINGS,
	parseVideoSettings
} from '#lib/components/app/media-player/video-settings.js';

describe('parseVideoSettings', () => {
	test('keeps valid saved values and defaults the rest', () => {
		const settings = parseVideoSettings(
			JSON.stringify({
				volume: 0.4,
				brightness: 0.6,
				speed: 1.5,
				fit: 'cover',
				turned: true,
				orientation: 'portrait'
			})
		);
		expect(settings).toEqual({
			volume: 0.4,
			brightness: 0.6,
			speed: 1.5,
			fit: 'cover',
			turned: true,
			orientation: 'portrait'
		});
		expect(parseVideoSettings(JSON.stringify({ volume: 3, speed: 7, fit: 'zoom' }))).toEqual(
			DEFAULT_VIDEO_SETTINGS
		);
		expect(parseVideoSettings('not json')).toEqual(DEFAULT_VIDEO_SETTINGS);
	});
});
