<script lang="ts">
	import { onDestroy, onMount, tick, untrack } from 'svelte';
	import type { PDFDocumentProxy } from 'pdfjs-dist';
	import { Shrink } from '@lucide/svelte';
	import * as m from '#lib/paraglide/messages.js';
	import { SPREAD_MIN_WIDTH, type ReaderMode, type TocItem } from './reader-prefs.svelte.js';

	let {
		url,
		mode,
		ink = null,
		start = 1,
		onPage,
		onToggleBars,
		onReady,
		onOutline
	}: {
		url: string;
		mode: ReaderMode;
		/** Color to draw the text in, over a see-through page; null keeps the page as printed. */
		ink?: string | null;
		start?: number;
		onPage: (page: number, total: number) => void;
		onToggleBars: () => void;
		onReady: (failed: boolean) => void;
		onOutline: (items: TocItem[]) => void;
	} = $props();

	let doc = $state.raw<PDFDocumentProxy | null>(null);
	let total = $state(0);
	let current = $state(1);
	// Width over height of the first page; other pages take their own once drawn.
	let ratio = $state(0.75);
	let box = $state<HTMLDivElement>();
	let boxWidth = $state(0);
	let boxHeight = $state(0);
	let pagedCanvas = $state<HTMLCanvasElement>();
	let facingCanvas = $state<HTMLCanvasElement>();
	let pagedTasks: Drawing[] = [];
	let pdfjs: typeof import('pdfjs-dist');
	let loadingTask: { destroy: () => Promise<void> } | null = null;

	// Zoom: `zoom` is what pages are drawn at; `preview` stretches them while a pinch or wheel is
	// still going, so the gesture stays smooth and pages are redrawn sharp once it ends.
	const MAX_ZOOM = 5;
	let zoom = $state(1);
	let preview = $state(1);
	// The spot being zoomed into: on screen (relative to the box) and in the content.
	let focus = $state({ screenX: 0, screenY: 0, x: 0, y: 0 });
	let anchor: { x: number; y: number; screenX: number; screenY: number; scale: number } | null =
		null;
	let commitTimer: ReturnType<typeof setTimeout> | undefined;

	const pageWidth = $derived(Math.min(boxWidth, 900) * zoom);
	// Two pages side by side (1-2, 3-4, ...) once the screen is wide enough for both.
	const spread = $derived(mode === 'double' && boxWidth >= SPREAD_MIN_WIDTH);
	const left = $derived(spread ? current - ((current - 1) % 2) : current);
	const facing = $derived(spread && left < total);
	// Ink: text keeps its darkness as opacity in the chosen color, the white paper turns clear.
	// Opacity is boosted so thin, anti-aliased strokes come out as solid as the rest of the screen,
	// and scaled by the pixel's own opacity so parts the page never painted stay clear.
	const INK_BOOST = 2;
	const inkId = `pdf-ink-${Math.random().toString(36).slice(2)}`;
	const inkMatrix = $derived.by(() => {
		if (!ink) return '';
		const [r, g, b] = [1, 3, 5].map((at) => parseInt(ink.slice(at, at + 2), 16) / 255);
		const [lr, lg, lb] = [0.2126, 0.7152, 0.0722].map((weight) => -weight * INK_BOOST);
		return `0 0 0 0 ${r} 0 0 0 0 ${g} 0 0 0 0 ${b} ${lr} ${lg} ${lb} ${INK_BOOST} 0`;
	});
	const paper = $derived(ink ? 'transparent' : '#ffffff');
	const canvasFilter = $derived(ink ? `url(#${inkId})` : undefined);
	const pageClass = $derived(ink ? 'relative' : 'relative shadow');

	onMount(async () => {
		try {
			pdfjs = await import('pdfjs-dist');
			const { default: worker } = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
			pdfjs.GlobalWorkerOptions.workerSrc = worker;
			const loading = pdfjs.getDocument({ url });
			loadingTask = loading;
			doc = await loading.promise;
			total = doc.numPages;
			const first = (await doc.getPage(1)).getViewport({ scale: 1 });
			ratio = first.width / first.height;
			current = Math.min(Math.max(1, start), total);
			onReady(false);
			await tick();
			goTo(current);
			doc
				.getOutline()
				.then((outline) => onOutline(toToc(outline ?? [], '')))
				.catch(() => {});
		} catch {
			onReady(true);
		}
	});

	onDestroy(() => {
		pagedTasks.forEach((task) => task.cancel());
		loadingTask?.destroy();
	});

	type Drawing = { cancel: () => void };

	const MAX_CANVAS_PIXELS = 16_000_000;

	// The latest drawing asked for each canvas; an older one still loading gives up.
	const latest = new WeakMap<HTMLCanvasElement, object>();

	/** Makes drawings still loading for this canvas give up. */
	function forget(canvas: HTMLCanvasElement) {
		latest.set(canvas, {});
	}

	/**
	 * Draws a page into a canvas, fitted to the given box and sharp on high-density screens,
	 * with an invisible text layer over it (the canvas's next sibling) so the text can be selected.
	 * The page is drawn off screen and copied over once done, so the old page stays until then
	 * instead of flashing blank, and overlapping drawings never share a canvas.
	 */
	async function draw(
		canvas: HTMLCanvasElement,
		number: number,
		width: number,
		height = Infinity
	): Promise<Drawing> {
		const token = {};
		latest.set(canvas, token);
		const current = () => latest.get(canvas) === token;
		const page = await doc!.getPage(number);
		if (!current()) return { cancel: () => {} };
		const base = page.getViewport({ scale: 1 });
		const scale = Math.min(width / base.width, height / base.height);
		// Match the screen's pixels, but stay under what browsers allow a canvas to hold.
		const area = base.width * base.height * scale * scale;
		const density = Math.min(devicePixelRatio || 1, 3, Math.sqrt(MAX_CANVAS_PIXELS / area));
		const viewport = page.getViewport({ scale: scale * density });
		const offscreen = document.createElement('canvas');
		offscreen.width = viewport.width;
		offscreen.height = viewport.height;
		const task = page.render({ canvas: offscreen, viewport });

		let text: InstanceType<typeof pdfjs.TextLayer> | null = null;
		task.promise
			.then(() => {
				if (!current()) return;
				canvas.width = offscreen.width;
				canvas.height = offscreen.height;
				canvas.style.width = `${viewport.width / density}px`;
				canvas.style.height = `${viewport.height / density}px`;
				canvas.getContext('2d')?.drawImage(offscreen, 0, 0);
				offscreen.width = 0;
				// Laid out in place, as it measures the words where they are shown.
				const layer = canvas.nextElementSibling as HTMLElement;
				layer.replaceChildren();
				layer.style.setProperty('--total-scale-factor', String(scale));
				text = new pdfjs.TextLayer({
					textContentSource: page.streamTextContent(),
					container: layer,
					viewport: page.getViewport({ scale })
				});
				text.render().catch(() => {});
			})
			.catch(() => {});
		return {
			cancel: () => {
				task.cancel();
				text?.cancel();
			}
		};
	}

	function show(number: number) {
		// A zoomed page starts from its top again.
		if (number !== current && mode !== 'scroll' && box) box.scrollTop = 0;
		current = number;
		onPage(number, total);
	}

	type OutlineNode = { title: string; dest: string | unknown[] | null; items: OutlineNode[] };

	function toToc(nodes: OutlineNode[], prefix: string): TocItem[] {
		return nodes.map((node, index) => ({
			key: `${prefix}${index}`,
			label: node.title,
			go: () => goToDest(node.dest),
			subitems: toToc(node.items ?? [], `${prefix}${index}.`)
		}));
	}

	async function goToDest(dest: string | unknown[] | null) {
		if (!doc || !dest) return;
		const explicit = typeof dest === 'string' ? await doc.getDestination(dest) : dest;
		const ref = explicit?.[0];
		if (ref == null) return;
		const index =
			typeof ref === 'number'
				? ref
				: await doc.getPageIndex(ref as Parameters<PDFDocumentProxy['getPageIndex']>[0]);
		goTo(index + 1);
	}

	export function goTo(number: number) {
		if (!doc) return;
		const page = Math.min(Math.max(1, number), total);
		if (mode === 'scroll') {
			box?.querySelector<HTMLElement>(`[data-page="${page}"]`)?.scrollIntoView();
		}
		show(page);
	}

	export function turn(step: 1 | -1) {
		if (mode !== 'scroll') goTo(left + step * (spread ? 2 : 1));
		else box?.scrollBy({ top: step * box.clientHeight * 0.9, behavior: 'smooth' });
	}

	// Paged: redraw the visible pages whenever they or the screen size change.
	$effect(() => {
		if (mode === 'scroll' || !doc || !pagedCanvas || !boxWidth) return;
		if (facing && !facingCanvas) return;
		const pages: [HTMLCanvasElement, number][] = [[pagedCanvas, left]];
		if (facing) pages.push([facingCanvas!, left + 1]);
		const width = (facing ? (boxWidth - 20) / 2 : boxWidth - 16) * zoom;
		const height = (boxHeight - 16) * zoom;
		pagedTasks.forEach((task) => task.cancel());
		const tasks: Drawing[] = (pagedTasks = []);
		Promise.all(
			pages.map(([canvas, number]) =>
				draw(canvas, number, width, height).then((drawing) =>
					tasks === pagedTasks ? tasks.push(drawing) : drawing.cancel()
				)
			)
		).then(() => tasks === pagedTasks && settle());
	});

	// Scroll: pages are laid out again whenever their width changes, which throws the scroll back to
	// the top. Ignore scrolling until the page being read (or the zoomed spot) is back in view.
	let holdScroll = false;
	$effect(() => {
		if (mode === 'scroll' && doc && pageWidth) {
			const page = untrack(() => current);
			holdScroll = true;
			tick().then(() => {
				if (anchor) settle();
				else box?.querySelector(`[data-page="${page}"]`)?.scrollIntoView();
				requestAnimationFrame(() => (holdScroll = false));
			});
		}
	});

	/** Draws a page while it is near the screen and frees it once far away, so long books fit in memory. */
	function lazyPage(canvas: HTMLCanvasElement, args: { number: number; width: number }) {
		let task: Drawing | null = null;
		let { number, width } = args;
		const observer = new IntersectionObserver(
			([entry]) => {
				task?.cancel();
				task = null;
				forget(canvas);
				if (!entry.isIntersecting) {
					canvas.width = 0;
					canvas.height = 0;
					canvas.nextElementSibling?.replaceChildren();
					return;
				}
				draw(canvas, number, width).then((drawing) => (task = drawing));
			},
			{ root: box, rootMargin: '150% 0px' }
		);
		observer.observe(canvas);
		return {
			update(next: { number: number; width: number }) {
				({ number, width } = next);
			},
			destroy() {
				task?.cancel();
				observer.disconnect();
			}
		};
	}

	function onScroll() {
		if (!box || holdScroll || mode !== 'scroll') return;
		const line = box.scrollTop + box.clientHeight / 3;
		for (const element of box.querySelectorAll<HTMLElement>('[data-page]')) {
			if (element.offsetTop + element.offsetHeight > line) {
				const number = Number(element.dataset.page);
				if (number !== current) show(number);
				return;
			}
		}
	}

	/** Remembers the spot under the fingers or the pointer, so zooming keeps it in place. */
	function aim(clientX: number, clientY: number) {
		if (!box || preview !== 1) return;
		const rect = box.getBoundingClientRect();
		const screenX = clientX - rect.left;
		const screenY = clientY - rect.top;
		focus = { screenX, screenY, x: box.scrollLeft + screenX, y: box.scrollTop + screenY };
	}

	function stretch(next: number) {
		preview = Math.min(MAX_ZOOM, Math.max(1, zoom * next)) / zoom;
	}

	/** Redraws at the new zoom; `settle` then scrolls so the focused spot is back under the fingers. */
	function commit() {
		clearTimeout(commitTimer);
		const next = Math.min(MAX_ZOOM, Math.max(1, zoom * preview));
		anchor = { ...focus, scale: next / zoom };
		preview = 1;
		if (next === zoom) {
			anchor = null;
			return;
		}
		zoom = next;
	}

	function settle() {
		if (!anchor || !box) return;
		box.scrollLeft = anchor.x * anchor.scale - anchor.screenX;
		box.scrollTop = anchor.y * anchor.scale - anchor.screenY;
		anchor = null;
	}

	export function resetZoom() {
		focus = { screenX: 0, screenY: 0, x: 0, y: 0 };
		preview = 1 / zoom;
		commit();
	}

	// Ctrl + wheel, which is also what a touchpad pinch sends.
	function zoomByWheel(node: HTMLElement) {
		const onWheel = (event: WheelEvent) => {
			if (!event.ctrlKey && !event.metaKey) return;
			event.preventDefault();
			aim(event.clientX, event.clientY);
			stretch(preview * Math.exp(-event.deltaY / 200));
			clearTimeout(commitTimer);
			commitTimer = setTimeout(commit, 200);
		};
		node.addEventListener('wheel', onWheel, { passive: false });
		return { destroy: () => node.removeEventListener('wheel', onWheel) };
	}

	function onKeydown(event: KeyboardEvent) {
		if (!(event.ctrlKey || event.metaKey) || !box) return;
		const step = { '=': 1.25, '+': 1.25, '-': 0.8, '0': 1 / zoom }[event.key];
		if (!step) return;
		event.preventDefault();
		const rect = box.getBoundingClientRect();
		aim(rect.left + rect.width / 2, rect.top + rect.height / 2);
		stretch(step);
		commit();
	}

	// Two fingers pinch; the page under them stays put.
	let touches: { id: number; x: number; y: number }[] = [];
	let pinchStart = 0;
	let pinched = false;
	const spread2 = () => {
		const [a, b] = touches;
		return Math.hypot(a.x - b.x, a.y - b.y);
	};

	// Paged: tap the sides or swipe to turn, tap the middle for the bars. Scroll: any tap toggles bars.
	let downX = 0;
	function onPointerDown(event: PointerEvent) {
		downX = event.clientX;
		if (event.pointerType !== 'touch') return;
		touches = [...touches, { id: event.pointerId, x: event.clientX, y: event.clientY }];
		if (touches.length === 2) {
			const [a, b] = touches;
			aim((a.x + b.x) / 2, (a.y + b.y) / 2);
			pinchStart = spread2();
			pinched = true;
		}
	}
	function onPointerMove(event: PointerEvent) {
		const touch = touches.find((other) => other.id === event.pointerId);
		if (!touch) return;
		touch.x = event.clientX;
		touch.y = event.clientY;
		if (touches.length === 2 && pinchStart) stretch(spread2() / pinchStart);
	}
	function onPointerEnd(event: PointerEvent) {
		const before = touches.length;
		touches = touches.filter((other) => other.id !== event.pointerId);
		if (touches.length === before) return;
		if (pinchStart && touches.length < 2) {
			pinchStart = 0;
			commit();
		}
	}
	function onPointerUp(event: PointerEvent) {
		onPointerEnd(event);
		// The last finger of a pinch lifting is not a tap.
		if (pinched) {
			if (touches.length === 0) pinched = false;
			return;
		}
		// Selecting text is not a tap or a swipe.
		if (window.getSelection()?.toString()) return;
		const moved = event.pointerType === 'mouse' ? 0 : event.clientX - downX;
		if (mode === 'scroll') {
			if (Math.abs(moved) < 10) onToggleBars();
			return;
		}
		// A zoomed page pans under the finger instead of turning.
		if (zoom > 1 && Math.abs(moved) > 10) return;
		if (Math.abs(moved) > 40) return turn(moved < 0 ? 1 : -1);
		const x = event.clientX / (event.currentTarget as HTMLElement).clientWidth;
		if (x < 0.3) turn(-1);
		else if (x > 0.7) turn(1);
		else onToggleBars();
	}
</script>

{#if ink}
	<svg class="absolute size-0" aria-hidden="true">
		<filter id={inkId} color-interpolation-filters="sRGB">
			<feColorMatrix type="matrix" values={inkMatrix} />
		</filter>
	</svg>
{/if}

<div
	bind:this={box}
	bind:clientWidth={boxWidth}
	bind:clientHeight={boxHeight}
	class="absolute inset-0 touch-pan-x touch-pan-y {mode === 'scroll' || zoom > 1
		? 'overflow-auto'
		: 'overflow-hidden'}"
	role="presentation"
	use:zoomByWheel
	onscroll={onScroll}
	onpointerdown={onPointerDown}
	onpointermove={onPointerMove}
	onpointerup={onPointerUp}
	onpointercancel={onPointerEnd}
>
	{#if doc && mode !== 'scroll'}
		<!-- Centered while it fits, scrollable from the top-left corner once zoomed past the screen. -->
		<div
			class="flex min-h-full w-max min-w-full"
			style:transform={preview === 1 ? undefined : `scale(${preview})`}
			style:transform-origin="{focus.x}px {focus.y}px"
		>
			<div class="m-auto flex items-center gap-1 p-2">
				<div class={pageClass} style:background={paper}>
					<canvas bind:this={pagedCanvas} class="block" style:filter={canvasFilter}></canvas>
					<div class="textLayer"></div>
				</div>
				{#if facing}
					<div class={pageClass} style:background={paper}>
						<canvas bind:this={facingCanvas} class="block" style:filter={canvasFilter}></canvas>
						<div class="textLayer"></div>
					</div>
				{/if}
			</div>
		</div>
	{:else if doc && pageWidth}
		<div
			class="flex w-max min-w-full flex-col items-center gap-2 p-2"
			style:transform={preview === 1 ? undefined : `scale(${preview})`}
			style:transform-origin="{focus.x}px {focus.y}px"
		>
			{#key pageWidth}
				{#each { length: total }, index (index)}
					<div
						data-page={index + 1}
						class={pageClass}
						style:background={paper}
						style:width="{pageWidth}px"
						style:min-height="{pageWidth / ratio}px"
					>
						<canvas
							class="block"
							style:filter={canvasFilter}
							use:lazyPage={{ number: index + 1, width: pageWidth }}
						></canvas>
						<div class="textLayer"></div>
					</div>
				{/each}
			{/key}
		</div>
	{/if}
</div>

{#if zoom > 1}
	<button
		class="absolute right-3 bottom-14 z-10 flex items-center gap-1.5 rounded-full bg-black/60 px-3 py-1.5 text-xs text-white tabular-nums hover:bg-black/80"
		aria-label={m['reader.fit_screen']({})}
		title={m['reader.fit_screen']({})}
		onclick={resetZoom}
	>
		<Shrink class="size-3.5" />
		{Math.round(zoom * 100)}%
	</button>
{/if}

<svelte:window onkeydown={onKeydown} />

<style>
	/* The parts of pdf.js's viewer styles its text layer needs: transparent text laid over the canvas. */
	:global(.textLayer) {
		position: absolute;
		inset: 0;
		overflow: clip;
		line-height: 1;
		text-align: initial;
		letter-spacing: normal;
		word-spacing: normal;
		text-size-adjust: none;
		forced-color-adjust: none;
		transform-origin: 0 0;
		z-index: 0;
		--min-font-size: 1;
		--text-scale-factor: calc(var(--total-scale-factor) * var(--min-font-size));
		--min-font-size-inv: calc(1 / var(--min-font-size));
	}
	:global(.textLayer :is(span, br)) {
		color: transparent;
		position: absolute;
		white-space: pre;
		cursor: text;
		transform-origin: 0% 0%;
		user-select: text;
	}
	:global(.textLayer > :not(.markedContent)),
	:global(.textLayer .markedContent span:not(.markedContent)) {
		z-index: 1;
		--font-height: 0;
		font-size: calc(var(--text-scale-factor) * var(--font-height));
		--scale-x: 1;
		--rotate: 0deg;
		transform: rotate(var(--rotate)) scaleX(var(--scale-x)) scale(var(--min-font-size-inv));
	}
	:global(.textLayer .markedContent) {
		display: contents;
	}
	:global(.textLayer ::selection) {
		background: rgb(0 100 255 / 0.3);
		color: transparent;
	}
	:global(.textLayer br::selection) {
		background: transparent;
	}
	:global(.textLayer .endOfContent) {
		display: block;
		position: absolute;
		inset: 100% 0 0;
		z-index: 0;
		cursor: default;
		user-select: none;
	}
	:global(.textLayer.selecting .endOfContent) {
		top: 0;
	}
</style>
