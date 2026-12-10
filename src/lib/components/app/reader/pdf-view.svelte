<script lang="ts">
	import { onDestroy, onMount, tick } from 'svelte';
	import type { PDFDocumentProxy } from 'pdfjs-dist';
	import {
		READER_THEMES,
		type ReaderMode,
		type ReaderTheme,
		type TocItem
	} from './reader-prefs.svelte.js';

	let {
		url,
		mode,
		theme,
		start = 1,
		onPage,
		onToggleBars,
		onReady,
		onOutline
	}: {
		url: string;
		mode: ReaderMode;
		theme: ReaderTheme;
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
	let pagedTask: Drawing | null = null;
	let pdfjs: typeof import('pdfjs-dist');
	let loadingTask: { destroy: () => Promise<void> } | null = null;

	const pageWidth = $derived(Math.min(boxWidth, 900));
	// Pages keep their own colors; sepia only tints the paper.
	const paper = $derived(theme === 'sepia' ? READER_THEMES.sepia.background : '#ffffff');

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
		pagedTask?.cancel();
		loadingTask?.destroy();
	});

	type Drawing = { cancel: () => void };

	/**
	 * Draws a page into a canvas, fitted to the given box and sharp on high-density screens,
	 * with an invisible text layer over it (the canvas's next sibling) so the text can be selected.
	 */
	async function draw(
		canvas: HTMLCanvasElement,
		number: number,
		width: number,
		height = Infinity
	): Promise<Drawing> {
		const page = await doc!.getPage(number);
		const base = page.getViewport({ scale: 1 });
		const scale = Math.min(width / base.width, height / base.height);
		const density = Math.min(devicePixelRatio || 1, 2);
		const viewport = page.getViewport({ scale: scale * density });
		canvas.width = viewport.width;
		canvas.height = viewport.height;
		canvas.style.width = `${viewport.width / density}px`;
		canvas.style.height = `${viewport.height / density}px`;
		const task = page.render({ canvas, viewport });
		task.promise.catch(() => {});

		const layer = canvas.nextElementSibling as HTMLElement;
		layer.replaceChildren();
		layer.style.setProperty('--total-scale-factor', String(scale));
		const text = new pdfjs.TextLayer({
			textContentSource: page.streamTextContent(),
			container: layer,
			viewport: page.getViewport({ scale })
		});
		text.render().catch(() => {});
		return {
			cancel: () => {
				task.cancel();
				text.cancel();
			}
		};
	}

	function show(number: number) {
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
		if (mode === 'paged') goTo(current + step);
		else box?.scrollBy({ top: step * box.clientHeight * 0.9, behavior: 'smooth' });
	}

	// Paged: redraw the one visible page whenever it or the screen size changes.
	$effect(() => {
		if (mode !== 'paged' || !doc || !pagedCanvas || !boxWidth) return;
		const [canvas, number, width, height] = [pagedCanvas, current, boxWidth, boxHeight];
		pagedTask?.cancel();
		draw(canvas, number, width - 16, height - 16).then((drawing) => (pagedTask = drawing));
	});

	// Scroll: keep the saved page in view when switching from paged.
	$effect(() => {
		if (mode === 'scroll' && doc && boxWidth) {
			const page = current;
			tick().then(() => box?.querySelector(`[data-page="${page}"]`)?.scrollIntoView());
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
		if (!box) return;
		const line = box.scrollTop + box.clientHeight / 3;
		for (const element of box.querySelectorAll<HTMLElement>('[data-page]')) {
			if (element.offsetTop + element.offsetHeight > line) {
				const number = Number(element.dataset.page);
				if (number !== current) show(number);
				return;
			}
		}
	}

	// Paged: tap the sides or swipe to turn, tap the middle for the bars. Scroll: any tap toggles bars.
	let downX = 0;
	function onPointerDown(event: PointerEvent) {
		downX = event.clientX;
	}
	function onPointerUp(event: PointerEvent) {
		// Selecting text is not a tap or a swipe.
		if (window.getSelection()?.toString()) return;
		const moved = event.pointerType === 'mouse' ? 0 : event.clientX - downX;
		if (mode === 'scroll') {
			if (Math.abs(moved) < 10) onToggleBars();
			return;
		}
		if (Math.abs(moved) > 40) return turn(moved < 0 ? 1 : -1);
		const x = event.clientX / (event.currentTarget as HTMLElement).clientWidth;
		if (x < 0.3) turn(-1);
		else if (x > 0.7) turn(1);
		else onToggleBars();
	}
</script>

<div
	bind:this={box}
	bind:clientWidth={boxWidth}
	bind:clientHeight={boxHeight}
	class="absolute inset-0 {mode === 'scroll' ? 'overflow-y-auto' : 'overflow-hidden'}"
	role="presentation"
	onscroll={onScroll}
	onpointerdown={onPointerDown}
	onpointerup={onPointerUp}
>
	{#if doc && mode === 'paged'}
		<div class="flex size-full items-center justify-center">
			<div class="relative shadow" style:background={paper}>
				<canvas bind:this={pagedCanvas} class="block mix-blend-multiply"></canvas>
				<div class="textLayer"></div>
			</div>
		</div>
	{:else if doc && pageWidth}
		<div class="flex flex-col items-center gap-2 py-2">
			{#each { length: total }, index (index)}
				<div
					data-page={index + 1}
					class="relative shadow"
					style:background={paper}
					style:width="{pageWidth}px"
					style:min-height="{pageWidth / ratio}px"
				>
					<canvas
						class="block mix-blend-multiply"
						use:lazyPage={{ number: index + 1, width: pageWidth }}
					></canvas>
					<div class="textLayer"></div>
				</div>
			{/each}
		</div>
	{/if}
</div>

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
