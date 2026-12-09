import { describe, expect, it } from 'vitest';
import { formatTime, nextIndex, previousIndex, samePlayback } from '#lib/playlist.js';

describe('playlist', () => {
	it('moves to the next track and stops at the end unless repeating', () => {
		const off = { shuffle: false, repeat: 'off' } as const;
		expect(nextIndex(0, 3, off)).toBe(1);
		expect(nextIndex(2, 3, off, true)).toBeNull();
		expect(nextIndex(2, 3, off)).toBe(0);
		expect(nextIndex(2, 3, { shuffle: false, repeat: 'all' }, true)).toBe(0);
		expect(nextIndex(1, 3, { shuffle: false, repeat: 'one' }, true)).toBe(1);
		expect(nextIndex(1, 3, { shuffle: false, repeat: 'one' })).toBe(2);
	});

	it('shuffles to a different track', () => {
		const shuffle = { shuffle: true, repeat: 'off' } as const;
		expect(nextIndex(1, 3, shuffle, false, () => 0)).toBe(0);
		expect(nextIndex(1, 3, shuffle, false, () => 0.99)).toBe(2);
	});

	it('goes back and wraps to the last track', () => {
		expect(previousIndex(2, 3)).toBe(1);
		expect(previousIndex(0, 3)).toBe(2);
	});

	it('formats times', () => {
		expect(formatTime(65)).toBe('1:05');
		expect(formatTime(3725)).toBe('1:02:05');
		expect(formatTime(NaN)).toBe('0:00');
	});

	it('treats small position drift on the same track as the same playback', () => {
		const base = {
			queue: [1, 2],
			current: 1,
			position: 30,
			shuffle: false,
			repeat: 'off' as const
		};
		expect(samePlayback(base, { ...base, position: 31 })).toBe(true);
		expect(samePlayback(base, { ...base, position: 45 })).toBe(false);
		expect(samePlayback(base, { ...base, current: 0 })).toBe(false);
		expect(samePlayback(base, { ...base, shuffle: true })).toBe(false);
	});
});
