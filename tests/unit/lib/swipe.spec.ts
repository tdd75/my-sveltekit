import { describe, expect, it } from 'vitest';
import { swipeDirection } from '#lib/swipe.js';

describe('swipeDirection', () => {
	it('counts long or fast drags and ignores small ones', () => {
		expect(swipeDirection(120, 0)).toBe(1);
		expect(swipeDirection(-120, 0)).toBe(-1);
		expect(swipeDirection(30, 0.8)).toBe(1);
		expect(swipeDirection(-30, -0.8)).toBe(-1);
		expect(swipeDirection(30, 0.1)).toBe(0);
	});
});
