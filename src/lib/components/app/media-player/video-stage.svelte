<!-- Our own controls around a video: tap and drag gestures on phones, keys and clicks on computers. -->
<script lang="ts">
	import { onDestroy, onMount, type Snippet } from 'svelte';
	import { formatTime } from '#lib/playlist.js';
	import { player } from '#lib/stores/player.svelte.js';
	import * as m from '#lib/paraglide/messages.js';
	import {
		FastForward,
		Lock,
		LockOpen,
		Ratio,
		RotateCwSquare,
		Sun,
		PictureInPicture2,
		Maximize,
		Minimize,
		Rewind,
		RotateCcw,
		RotateCw,
		SkipBack,
		SkipForward,
		Volume2,
		VolumeX
	} from '@lucide/svelte';
	import { dragSeekSeconds, formatOffset, holdSpeed } from './video-seek.js';
	import { MAX_LOUDNESS, existingGain, gainFor, volumeWritable } from './video-audio.js';

	let {
		children,
		header,
		fullscreen = $bindable(false),
		hasPrevious = false,
		hasNext = false,
		onPrevious,
		onNext
	}: {
		/** Renders the `<video>`, without native controls. */
		children: Snippet;
		/** The page shows its own title bar; full screen hides it, so it floats over the video instead. */
		header?: Snippet;
		fullscreen?: boolean;
		hasPrevious?: boolean;
		hasNext?: boolean;
		onPrevious?: () => void;
		onNext?: () => void;
	} = $props();

	const SKIP = 10;

	let stage = $state<HTMLDivElement>();
	let video = $state<HTMLVideoElement | null>(null);
	let paused = $state(true);
	let time = $state(0);
	let duration = $state(0);
	let buffered = $state(0);
	let muted = $state(false);
	let volume = $state(1);
	let controlsShown = $state(true);
	// Firefox has no picture-in-picture API, and phones may turn it off.
	let pipSupported = $state(false);

	// Big label in the middle while dragging to seek, small one on the side after double taps.
	let dragHint = $state<{ offset: number; target: number } | null>(null);
	let tapHint = $state<{ side: -1 | 1; seconds: number } | null>(null);
	// Locked: touches do nothing until unlocked, so the video can't be bumped while watching.
	let locked = $state(false);
	type Fit = 'contain' | 'cover' | 'fill';
	const FITS: Fit[] = ['contain', 'cover', 'fill'];
	let fit = $state<Fit>('contain');
	const fitLabels: Record<Fit, () => string> = {
		contain: () => m['media.aspect_fit']({}),
		cover: () => m['media.aspect_fill']({}),
		fill: () => m['media.aspect_stretch']({})
	};
	// A short note in the middle after a change, e.g. the new aspect.
	let flash = $state<string | null>(null);
	let flashTimer: ReturnType<typeof setTimeout> | undefined;

	function notify(text: string) {
		flash = text;
		clearTimeout(flashTimer);
		flashTimer = setTimeout(() => (flash = null), 900);
	}

	function cycleFit() {
		fit = FITS[(FITS.indexOf(fit) + 1) % FITS.length];
		notify(fitLabels[fit]());
		showControls();
	}

	$effect(() => {
		if (video) video.style.objectFit = fit;
	});

	function lock() {
		locked = true;
		controlsShown = false;
		notify(m['media.locked']({}));
	}

	// Turns the video sideways or back. Phones turn the whole screen, which browsers only allow
	// full screen; where that isn't possible the picture itself is turned inside the player.
	let turned = $state(false);
	let stageWidth = $state(0);
	let stageHeight = $state(0);

	async function rotate() {
		showControls();
		const orientation = screen.orientation as ScreenOrientation & {
			lock?: (orientation: string) => Promise<void>;
		};
		if (orientation?.lock && matchMedia('(hover: none)').matches) {
			if (!document.fullscreenElement) await stage?.requestFullscreen?.().catch(() => {});
			const next = orientation.type.startsWith('landscape') ? 'portrait' : 'landscape';
			try {
				await orientation.lock(next);
				return;
			} catch {
				// not allowed here; turn the picture instead
			}
		}
		turned = !turned;
	}

	$effect(() => {
		if (!video) return;
		const style = video.style;
		if (turned && stageWidth && stageHeight) {
			Object.assign(style, {
				position: 'absolute',
				top: '50%',
				left: '50%',
				width: `${stageHeight}px`,
				height: `${stageWidth}px`,
				maxWidth: 'none',
				maxHeight: 'none',
				transform: 'translate(-50%, -50%) rotate(90deg)'
			});
		} else {
			for (const key of [
				'position',
				'top',
				'left',
				'width',
				'height',
				'maxWidth',
				'maxHeight',
				'transform'
			] as const) {
				style[key] = '';
			}
		}
	});

	// Swiping up and down: the right half sets the volume, the left half the brightness.
	let brightness = $state(1);
	let level = $state<{ kind: 'volume' | 'brightness'; value: number } | null>(null);
	let levelTimer: ReturnType<typeof setTimeout> | undefined;

	function showLevel(kind: 'volume' | 'brightness', value: number, linger = 800) {
		level = { kind, value };
		clearTimeout(levelTimer);
		if (linger) levelTimer = setTimeout(() => (level = null), linger);
	}

	$effect(() => {
		if (video) video.style.filter = brightness === 1 ? '' : `brightness(${brightness})`;
	});

	// Holding on the picture plays faster (or slower, dragging left) until let go.
	let holdRate = $state<number | null>(null);

	const progress = $derived(duration ? (time / duration) * 100 : 0);

	// The `<video>` is replaced on each new file, so follow its events from the stage instead.
	const EVENTS = [
		'loadedmetadata',
		'durationchange',
		'timeupdate',
		'play',
		'pause',
		'progress',
		'ratechange',
		'volumechange'
	];

	function sync(event: Event) {
		const target = event.target;
		if (!(target instanceof HTMLVideoElement)) return;
		if (video !== target) {
			video = target;
			// A new file keeps the chosen sound; the speed follows `player.videoSpeed` below.
			target.muted = muted;
			applyLoudness(target, volume);
		}
		paused = target.paused;
		time = target.currentTime;
		duration = Number.isFinite(target.duration) ? target.duration : 0;
		const ranges = target.buffered;
		buffered = ranges.length ? ranges.end(ranges.length - 1) : 0;
		muted = target.muted;
		// A routed video plays at full volume and is set through its gain instead.
		if (!existingGain(target)) volume = target.volume;
		if (event.type === 'play' || event.type === 'pause') showControls();
	}

	onMount(() => {
		for (const type of EVENTS) stage!.addEventListener(type, sync, true);
		video = stage!.querySelector('video');
		if (video) paused = video.paused;
		pipSupported = document.pictureInPictureEnabled === true;
		showControls();
	});

	onDestroy(() => {
		clearTimeout(hideTimer);
		clearTimeout(tapTimer);
		clearTimeout(tapHintTimer);
		clearTimeout(holdTimer);
		clearTimeout(flashTimer);
		clearTimeout(levelTimer);
	});

	// Controls fade away while playing and come back on any touch or mouse movement.
	let hideTimer: ReturnType<typeof setTimeout> | undefined;
	function showControls() {
		controlsShown = true;
		clearTimeout(hideTimer);
		hideTimer = setTimeout(() => {
			if (video && !video.paused && !dragHint) controlsShown = false;
		}, 3000);
	}

	function togglePlay() {
		if (!video) return;
		if (video.paused) video.play().catch(() => {});
		else video.pause();
	}

	function seekTo(seconds: number) {
		if (!video || !duration) return;
		video.currentTime = Math.min(Math.max(0, seconds), duration);
		time = video.currentTime;
	}

	function skip(seconds: number) {
		if (video) seekTo(video.currentTime + seconds);
		showControls();
	}

	$effect(() => {
		if (video && holdRate === null) video.playbackRate = player.videoSpeed;
	});

	async function togglePictureInPicture() {
		if (!video) return;
		if (document.pictureInPictureElement) await document.exitPictureInPicture().catch(() => {});
		else await video.requestPictureInPicture().catch(() => {});
	}

	function toggleMute() {
		if (!video) return;
		video.muted = !video.muted;
		if (!video.muted && volume === 0) setVolume(1);
	}

	// Up to 100% uses the element's own volume where it can; louder, or on iOS, goes through Web Audio.
	function applyLoudness(target: HTMLVideoElement, value: number) {
		const gain = existingGain(target) ?? (value > 1 || !volumeWritable() ? gainFor(target) : null);
		if (gain) {
			target.volume = 1;
			gain.gain.value = value;
		} else target.volume = Math.min(1, value);
	}

	function setVolume(value: number, linger = 800) {
		if (!video) return;
		const max = video.crossOrigin === null ? 1 : MAX_LOUDNESS;
		const clamped = Math.min(max, Math.max(0, value));
		volume = clamped;
		applyLoudness(video, clamped);
		video.muted = clamped === 0;
		showLevel('volume', clamped, linger);
	}

	function setBrightness(value: number, linger = 800) {
		brightness = Math.min(1.5, Math.max(0.2, value));
		showLevel('brightness', brightness, linger);
	}

	async function toggleFullscreen() {
		if (document.fullscreenElement) {
			await document.exitFullscreen().catch(() => {});
			return;
		}
		if (stage?.requestFullscreen) {
			await stage.requestFullscreen().catch(() => {});
			// Phones turn sideways for a video; browsers that can't just ignore it.
			const orientation = screen.orientation as ScreenOrientation & {
				lock?: (orientation: string) => Promise<void>;
			};
			orientation.lock?.('landscape').catch(() => {});
		} else {
			// iPhones only let the video itself go full screen.
			(
				video as HTMLVideoElement & { webkitEnterFullscreen?: () => void }
			)?.webkitEnterFullscreen?.();
		}
	}

	function onFullscreenChange() {
		fullscreen = document.fullscreenElement === stage;
		if (!fullscreen) screen.orientation?.unlock?.();
	}

	// Gestures: a sideways drag seeks (further means faster) and a double tap or click on a side
	// skips 10 s. A single tap shows or hides the controls, a single click plays or pauses, and a
	// double click in the middle goes full screen.
	let down: {
		x: number;
		y: number;
		start: number;
		pointer: string;
		volume: number;
		brightness: number;
		side: 'volume' | 'brightness';
	} | null = null;
	let sliding = false;
	let holdTimer: ReturnType<typeof setTimeout> | undefined;
	let lastTap = { at: 0, side: 0 };
	let tapTimer: ReturnType<typeof setTimeout> | undefined;
	let tapHintTimer: ReturnType<typeof setTimeout> | undefined;

	function onPointerDown(event: PointerEvent) {
		if (event.button !== 0) return;
		down = {
			x: event.clientX,
			y: event.clientY,
			start: video?.currentTime ?? 0,
			pointer: event.pointerType,
			volume: video?.muted ? 0 : volume,
			brightness,
			side:
				event.offsetX > (event.currentTarget as HTMLElement).clientWidth / 2
					? 'volume'
					: 'brightness'
		};
		sliding = false;
		clearTimeout(holdTimer);
		holdTimer = setTimeout(startHold, 400);
	}

	function startHold() {
		if (!down || !video || video.paused || dragHint) return;
		holdRate = 2;
		video.playbackRate = 2;
		controlsShown = false;
	}

	function endHold() {
		clearTimeout(holdTimer);
		if (holdRate === null) return;
		holdRate = null;
		if (video) video.playbackRate = player.videoSpeed;
	}

	function onPointerMove(event: PointerEvent) {
		if (event.pointerType === 'mouse') showControls();
		if (!down) return;
		const dx = event.clientX - down.x;
		const dy = event.clientY - down.y;
		const width = (event.currentTarget as HTMLElement).clientWidth;
		if (holdRate !== null) {
			holdRate = holdSpeed(dx, width);
			if (video) video.playbackRate = holdRate;
			return;
		}
		if (Math.hypot(dx, dy) > 12) clearTimeout(holdTimer);
		if (!dragHint && (sliding || (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)))) {
			// A full swipe over 70% of the height goes from none to all.
			sliding = true;
			const change = -dy / ((event.currentTarget as HTMLElement).clientHeight * 0.7);
			if (down.side === 'volume') setVolume(down.volume + change, 0);
			else setBrightness(down.brightness + change * 1.3, 0);
			return;
		}
		if (down.pointer === 'mouse' || !duration) return;
		if (!dragHint && (Math.abs(dx) < 12 || Math.abs(dx) < Math.abs(dy))) return;
		const offset = dragSeekSeconds(dx, width, duration);
		const target = Math.min(Math.max(0, down.start + offset), duration);
		dragHint = { offset: target - down.start, target };
		controlsShown = true;
	}

	function onPointerUp(event: PointerEvent) {
		const start = down;
		down = null;
		if (!start) return;
		if (holdRate !== null) {
			endHold();
			return;
		}
		clearTimeout(holdTimer);
		if (sliding) {
			sliding = false;
			levelTimer = setTimeout(() => (level = null), 600);
			return;
		}
		if (dragHint) {
			seekTo(dragHint.target);
			dragHint = null;
			showControls();
			return;
		}
		if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > 12) return;

		const mouse = start.pointer === 'mouse';
		const width = (event.currentTarget as HTMLElement).clientWidth;
		const x = event.offsetX / width;
		const side = x < 0.35 ? -1 : x > 0.65 ? 1 : 0;
		const now = performance.now();
		if (now - lastTap.at < 300 && side === lastTap.side) {
			clearTimeout(tapTimer);
			lastTap = { at: now, side };
			if (side !== 0) doubleTapSkip(side);
			else if (mouse) toggleFullscreen();
			else togglePlay();
			return;
		}
		lastTap = { at: now, side };
		// Wait a moment in case a second tap turns this into a double tap.
		tapTimer = setTimeout(() => {
			if (mouse) togglePlay();
			else if (controlsShown) controlsShown = false;
			else showControls();
		}, 300);
	}

	// Repeated taps keep adding up: 10 s, 20 s, 30 s...
	function doubleTapSkip(side: -1 | 1) {
		skip(side * SKIP);
		tapHint = { side, seconds: tapHint?.side === side ? tapHint.seconds + SKIP : SKIP };
		clearTimeout(tapHintTimer);
		tapHintTimer = setTimeout(() => (tapHint = null), 700);
	}

	function onKeydown(event: KeyboardEvent) {
		const target = event.target as HTMLElement;
		if (target.closest('input, textarea, select, [contenteditable], [role="menu"]')) return;
		if (event.ctrlKey || event.metaKey || event.altKey) return;
		const actions: Record<string, () => void> = {
			' ': togglePlay,
			k: togglePlay,
			ArrowLeft: () => skip(-5),
			ArrowRight: () => skip(5),
			j: () => skip(-SKIP),
			l: () => skip(SKIP),
			ArrowUp: () => setVolume(volume + 0.1),
			ArrowDown: () => setVolume(volume - 0.1),
			m: toggleMute,
			f: toggleFullscreen
		};
		const action = actions[event.key];
		if (!action) return;
		event.preventDefault();
		action();
		showControls();
	}

	const centerButton =
		'flex items-center justify-center rounded-full bg-black/45 backdrop-blur-sm transition-transform hover:scale-105';
	const sideButton =
		'flex size-11 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-sm transition-opacity duration-200 hover:bg-black/70';
	const iconButton =
		'flex size-10 shrink-0 items-center justify-center rounded-full text-white transition-colors hover:bg-white/15 disabled:opacity-30';
</script>

<svelte:window onkeydown={onKeydown} />
<svelte:document onfullscreenchange={onFullscreenChange} />

<div
	bind:this={stage}
	bind:clientWidth={stageWidth}
	bind:clientHeight={stageHeight}
	style:height={turned && !fullscreen ? 'min(calc(100dvh - 7rem), 80vw)' : undefined}
	class="group/stage relative flex size-full items-center justify-center overflow-hidden bg-black select-none [&:fullscreen_video]:h-full [&:fullscreen_video]:max-h-none {controlsShown ||
	locked
		? ''
		: 'cursor-none'}"
>
	{@render children()}

	{#if fullscreen && header}
		<div
			class="absolute inset-x-0 top-0 z-10 bg-linear-to-b from-black/80 via-black/40 to-transparent pb-8 transition-opacity duration-200 {controlsShown &&
			!locked
				? 'opacity-100'
				: 'pointer-events-none opacity-0'}"
		>
			{@render header()}
		</div>
	{/if}

	<!-- Catches taps and drags over the picture; the controls sit above it. -->
	<div
		class="absolute inset-0 touch-none [-webkit-touch-callout:none] {locked ? 'hidden' : ''}"
		role="presentation"
		onpointerdown={onPointerDown}
		onpointermove={onPointerMove}
		onpointerup={onPointerUp}
		onpointercancel={() => {
			down = null;
			dragHint = null;
			endHold();
		}}
		onpointerleave={(event) => {
			if (event.pointerType !== 'mouse') return;
			down = null;
			endHold();
		}}
		oncontextmenu={(event) => event.preventDefault()}
		onwheel={(event) => {
			// The mouse wheel sets the volume, as the slider is gone.
			event.preventDefault();
			setVolume((video?.muted ? 0 : volume) - event.deltaY / 1000);
		}}
	></div>

	{#if locked}
		<!-- Everything else stays out of reach until unlocked. -->
		<div class="absolute inset-0 touch-none" role="presentation"></div>
	{/if}
	<!-- Side tools. Lock first: while locked it is the only thing that still answers, and stays in view. -->
	<div class="absolute top-1/2 left-3 z-10 flex -translate-y-1/2 flex-col gap-3">
		<button
			class="{sideButton} {controlsShown || locked
				? 'opacity-100'
				: 'pointer-events-none opacity-0'}"
			aria-label={locked ? m['media.unlock']({}) : m['media.lock']({})}
			title={locked ? m['media.unlock']({}) : m['media.lock']({})}
			aria-pressed={locked}
			onclick={() => {
				if (locked) {
					locked = false;
					showControls();
				} else lock();
			}}
		>
			{#if locked}<Lock class="size-5" />{:else}<LockOpen class="size-5" />{/if}
		</button>
		{#if !locked}
			<button
				class="{sideButton} {controlsShown ? 'opacity-100' : 'pointer-events-none opacity-0'}"
				aria-label={m['media.rotate']({})}
				title={m['media.rotate']({})}
				aria-pressed={turned}
				onclick={rotate}
			>
				<RotateCwSquare class="size-5" />
			</button>
			<button
				class="{sideButton} {controlsShown ? 'opacity-100' : 'pointer-events-none opacity-0'}"
				aria-label="{m['media.aspect']({})}: {fitLabels[fit]()}"
				title="{m['media.aspect']({})}: {fitLabels[fit]()}"
				onclick={cycleFit}
			>
				<Ratio class="size-5" />
			</button>
			{#if pipSupported}
				<button
					class="{sideButton} {controlsShown ? 'opacity-100' : 'pointer-events-none opacity-0'}"
					aria-label={m['media.picture_in_picture']({})}
					title={m['media.picture_in_picture']({})}
					onclick={togglePictureInPicture}
				>
					<PictureInPicture2 class="size-5" />
				</button>
			{/if}
		{/if}
	</div>

	{#if level}
		{@const max = level.kind === 'volume' ? MAX_LOUDNESS : 1.5}
		<div
			class="pointer-events-none absolute top-6 left-1/2 z-10 flex -translate-x-1/2 items-center gap-2.5 rounded-full bg-black/60 px-4 py-2 text-white backdrop-blur-sm"
		>
			{#if level.kind === 'brightness'}<Sun class="size-4" />{:else if level.value === 0}<VolumeX
					class="size-4"
				/>{:else}<Volume2 class="size-4" />{/if}
			<!-- The tick marks 100%; past it the bar turns amber. -->
			<span class="relative h-1 w-28 rounded-full bg-white/25">
				<span
					class="absolute inset-y-0 left-0 rounded-full {level.value > 1
						? 'bg-amber-400'
						: 'bg-white'}"
					style:width="{(level.value / max) * 100}%"
				></span>
				<span class="absolute -top-0.5 h-2 w-px bg-white/70" style:left="{100 / max}%"></span>
			</span>
			<span class="w-10 text-right text-xs tabular-nums">{Math.round(level.value * 100)}%</span>
		</div>
	{/if}

	{#if flash}
		<div
			class="pointer-events-none absolute top-6 left-1/2 z-10 -translate-x-1/2 rounded-full bg-black/60 px-4 py-2 text-sm font-medium text-white backdrop-blur-sm"
		>
			{flash}
		</div>
	{/if}

	{#if holdRate !== null}
		<div
			class="pointer-events-none absolute top-4 left-1/2 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-black/60 px-3 py-1.5 text-sm font-semibold text-white tabular-nums backdrop-blur-sm"
		>
			<span>{holdRate}x</span>
			{#if holdRate > 1}<FastForward class="size-4 fill-current" />{:else}<Rewind
					class="size-4 rotate-180 fill-current"
				/>{/if}
		</div>
	{/if}

	{#if dragHint}
		<div
			class="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-1 bg-black/40 text-white"
		>
			<span class="text-4xl font-semibold tabular-nums">
				{formatOffset(dragHint.offset, formatTime)}
			</span>
			<span class="text-sm text-white/80 tabular-nums">
				{formatTime(dragHint.target)} / {formatTime(duration)}
			</span>
		</div>
	{/if}

	{#if tapHint}
		<div
			class="pointer-events-none absolute inset-y-0 flex w-1/3 flex-col items-center justify-center gap-1 bg-white/10 text-white {tapHint.side <
			0
				? 'left-0 rounded-r-[50%]'
				: 'right-0 rounded-l-[50%]'}"
		>
			{#if tapHint.side < 0}<RotateCcw class="size-7" />{:else}<RotateCw class="size-7" />{/if}
			<span class="text-sm font-semibold tabular-nums">
				{formatOffset(tapHint.side * tapHint.seconds, (seconds) =>
					m['media.seconds_short']({ count: seconds })
				)}
			</span>
		</div>
	{/if}

	<!-- Previous, play and next in the middle, showing and hiding with the other controls. -->
	{#if !dragHint && !locked}
		<div
			class="pointer-events-none absolute inset-0 flex items-center justify-center gap-8 text-white transition-opacity duration-200 sm:gap-14 {controlsShown ||
			paused
				? 'opacity-100'
				: 'opacity-0'}"
		>
			{#if onPrevious || onNext}
				<button
					class="{centerButton} {controlsShown || paused
						? 'pointer-events-auto'
						: ''} size-12 disabled:opacity-30"
					aria-label={m['media.previous']({})}
					title={m['media.previous']({})}
					disabled={!hasPrevious}
					onclick={onPrevious}
				>
					<SkipBack class="size-6 fill-current" />
				</button>
			{/if}
			<button
				class="{centerButton} {controlsShown || paused
					? 'pointer-events-auto'
					: ''} size-16 sm:size-20"
				aria-label={paused ? m['media.play']({}) : m['media.pause']({})}
				title={paused ? m['media.play']({}) : m['media.pause']({})}
				onclick={togglePlay}
			>
				<!-- Drawn here so the triangle's middle sits in the button's middle. -->
				<svg viewBox="0 0 24 24" class="size-9 fill-current sm:size-11" aria-hidden="true">
					{#if paused}
						<path
							d="M8 5.6v12.8a1 1 0 0 0 1.52.85l10.4-6.4a1 1 0 0 0 0-1.7L9.52 4.75A1 1 0 0 0 8 5.6Z"
						/>
					{:else}
						<rect x="6" y="5" width="4" height="14" rx="1.2" />
						<rect x="14" y="5" width="4" height="14" rx="1.2" />
					{/if}
				</svg>
			</button>
			{#if onPrevious || onNext}
				<button
					class="{centerButton} {controlsShown || paused
						? 'pointer-events-auto'
						: ''} size-12 disabled:opacity-30"
					aria-label={m['media.next']({})}
					title={m['media.next']({})}
					disabled={!hasNext}
					onclick={onNext}
				>
					<SkipForward class="size-6 fill-current" />
				</button>
			{/if}
		</div>
	{/if}

	<div
		class="absolute inset-x-0 bottom-0 bg-linear-to-t from-black/80 via-black/40 to-transparent px-3 pt-10 pb-2 text-white transition-opacity duration-200 sm:px-4 {controlsShown &&
		!locked
			? 'opacity-100'
			: 'pointer-events-none opacity-0'}"
	>
		<div class="relative flex h-5 items-center">
			<div class="pointer-events-none absolute inset-x-0 h-1 rounded-full bg-white/20">
				<div
					class="h-full rounded-full bg-white/35"
					style:width="{duration ? (buffered / duration) * 100 : 0}%"
				></div>
			</div>
			<input
				type="range"
				class="media-range video-range relative w-full"
				min="0"
				max={duration || 0}
				step="any"
				value={time}
				style="--progress: {progress}%"
				aria-label={m['media.seek']({})}
				oninput={(event) => seekTo(Number(event.currentTarget.value))}
				onpointerdown={showControls}
			/>
		</div>

		<div class="flex items-center gap-0.5 sm:gap-1">
			<span class="mr-1 ml-1.5 text-xs whitespace-nowrap text-white/90 tabular-nums sm:text-sm">
				{formatTime(time)} / {formatTime(duration)}
			</span>
			<span class="flex-1"></span>

			<button
				class={iconButton}
				aria-label={fullscreen ? m['reader.exit_fullscreen']({}) : m['reader.fullscreen']({})}
				title={fullscreen ? m['reader.exit_fullscreen']({}) : m['reader.fullscreen']({})}
				onclick={toggleFullscreen}
			>
				{#if fullscreen}<Minimize class="size-5" />{:else}<Maximize class="size-5" />{/if}
			</button>
		</div>
	</div>
</div>
