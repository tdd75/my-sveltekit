/** Speeds offered in the video menu. */
export const VIDEO_SPEEDS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];

/**
 * Seconds to skip for a sideways drag: steady near the start for fine steps, then speeding up with
 * the distance so a long drag crosses a long video. Across the whole width that is 90 s plus 60% of
 * the video, e.g. about 37 minutes in an hour-long one.
 */
export function dragSeekSeconds(dx: number, width: number, duration: number): number {
	if (!width || !Number.isFinite(duration) || duration <= 0) return 0;
	const fraction = Math.min(Math.abs(dx) / width, 1);
	return Math.sign(dx) * (fraction * 90 + fraction ** 3 * duration * 0.6);
}

/** "+1:05" or "-0:10", for the label shown while seeking. */
export function formatOffset(seconds: number, format: (seconds: number) => string): string {
	return `${seconds < 0 ? '-' : '+'}${format(Math.abs(seconds))}`;
}

/**
 * Speed while holding on the video: 2× at first, up to 4× dragging right, 1× down to 0.25× dragging
 * left; a short drag (a quarter of the width, at most 120 px) reaches either end. Steps of 0.25×.
 */
export function holdSpeed(dx: number, width: number): number {
	const reach = Math.min(width * 0.25, 120);
	const pull = reach ? Math.max(-1, Math.min(1, dx / reach)) : 0;
	const speed = pull >= 0 ? 2 + pull * 2 : 1 + pull * 0.75;
	return Math.round(speed * 4) / 4;
}
