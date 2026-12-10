// Routes a video's sound through Web Audio, so it can be set where the element's own volume is
// ignored (iPhone, iPad) and turned up past 100%.

/** Loudest boost, as a multiple of the original sound. */
export const MAX_LOUDNESS = 2;

let context: AudioContext | null = null;
const gains = new WeakMap<HTMLMediaElement, GainNode>();

/** The gain of an already routed video. */
export function existingGain(video: HTMLMediaElement): GainNode | undefined {
	return gains.get(video);
}

/** Routes the video once; null when it can't be (no CORS, or no Web Audio). Call from a gesture. */
export function gainFor(video: HTMLMediaElement): GainNode | null {
	const known = gains.get(video);
	if (known) {
		if (context?.state === 'suspended') context.resume().catch(() => {});
		return known;
	}
	// Without CORS the routed sound would be silenced.
	if (video.crossOrigin === null || typeof AudioContext === 'undefined') return null;
	try {
		context ??= new AudioContext();
		if (context.state === 'suspended') context.resume().catch(() => {});
		const gain = context.createGain();
		context.createMediaElementSource(video).connect(gain).connect(context.destination);
		gains.set(video, gain);
		return gain;
	} catch {
		return null;
	}
}

let writable: boolean | undefined;

/** iOS keeps `volume` at 1 whatever is set. */
export function volumeWritable(): boolean {
	if (writable === undefined) {
		const probe = document.createElement('audio');
		probe.volume = 0.5;
		writable = probe.volume === 0.5;
	}
	return writable;
}
