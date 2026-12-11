import { describe, expect, test } from 'vitest';
import {
	dragSeekSeconds,
	formatOffset,
	holdSpeed
} from '#lib/components/app/media-player/video-seek.js';
import { formatTime } from '#lib/playlist.js';

describe('dragSeekSeconds', () => {
	test('short drags step finely and long drags cover most of a long video', () => {
		const hour = 3600;
		expect(Math.round(dragSeekSeconds(40, 400, hour))).toBe(11);
		expect(Math.round(dragSeekSeconds(-400, 400, hour))).toBe(-2250);
		expect(dragSeekSeconds(800, 400, hour)).toBe(dragSeekSeconds(400, 400, hour));
	});

	test('labels the offset with its direction', () => {
		expect(formatOffset(65, formatTime)).toBe('+1:05');
		expect(formatOffset(-10, formatTime)).toBe('-0:10');
	});

	test('holding plays at 2x, faster to the right and slower to the left', () => {
		expect(holdSpeed(0, 400)).toBe(2);
		expect(holdSpeed(100, 400)).toBe(4);
		expect(holdSpeed(60, 1000)).toBe(3);
		expect(holdSpeed(-1, 400)).toBe(1);
		expect(holdSpeed(-100, 400)).toBe(0.25);
	});
});
