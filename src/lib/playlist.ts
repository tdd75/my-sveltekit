export type Repeat = 'off' | 'all' | 'one';

export interface PlayMode {
	shuffle: boolean;
	repeat: Repeat;
}

/** Track to play after `current`, or null when the queue ends; `ended` means the track finished on its own. */
export function nextIndex(
	current: number,
	length: number,
	mode: PlayMode,
	ended = false,
	random = Math.random
): number | null {
	if (length === 0) return null;
	if (ended && mode.repeat === 'one') return current;
	if (mode.shuffle && length > 1) {
		const pick = Math.floor(random() * (length - 1));
		return pick >= current ? pick + 1 : pick;
	}
	if (current + 1 < length) return current + 1;
	return mode.repeat === 'off' && ended ? null : 0;
}

export function previousIndex(current: number, length: number): number {
	return current > 0 ? current - 1 : Math.max(length - 1, 0);
}

export function formatTime(seconds: number): string {
	if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
	const whole = Math.floor(seconds);
	const h = Math.floor(whole / 3600);
	const m = Math.floor((whole % 3600) / 60);
	const s = String(whole % 60).padStart(2, '0');
	return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

/** Same track, settings and position within a couple of seconds. */
export function samePlayback(
	a: { queue: number[]; current: number; position: number; shuffle: boolean; repeat: Repeat },
	b: { queue: number[]; current: number; position: number; shuffle: boolean; repeat: Repeat }
) {
	return (
		a.queue[a.current] === b.queue[b.current] &&
		a.queue.length === b.queue.length &&
		a.shuffle === b.shuffle &&
		a.repeat === b.repeat &&
		Math.abs(a.position - b.position) < 2
	);
}
