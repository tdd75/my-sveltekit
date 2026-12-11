<script lang="ts">
	import { onDestroy, onMount, tick } from 'svelte';
	import { Popover } from 'bits-ui';
	import {
		ALargeSmall,
		ArrowLeft,
		BookOpen,
		Download,
		List,
		LoaderCircle,
		Maximize,
		Minimize,
		RectangleVertical,
		ScrollText
	} from '@lucide/svelte';
	import type { Book, NavItem, Rendition } from 'epubjs';
	import { browser } from '$app/env';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { fileService, type StoredFile } from '#lib/services/file.js';
	import {
		READER_BACKDROPS,
		READER_FONTS,
		SPREAD_MIN_WIDTH,
		readerPrefs,
		markRead,
		savePosition,
		savedPosition,
		type ReaderMode,
		type TocItem
	} from './reader-prefs.svelte.js';
	import * as m from '#lib/paraglide/messages.js';
	import PdfView from './pdf-view.svelte';
	import ReaderSettings from './reader-settings.svelte';
	import FileMenu from '../file-menu.svelte';
	import TranslatePopup, { type Picked } from './translate-popup.svelte';

	let { id }: { id: number } = $props();

	let file = $state<StoredFile | null>(null);
	let failed = $state(false);
	let loading = $state(true);
	let barsShown = $state(true);
	let text = $state<string | null>(null);
	let toc = $state<TocItem[]>([]);
	let tocOpen = $state(false);
	let pageInput = $state('');
	let percent = $state<number | null>(null);
	// Where the progress slider is while it is being dragged, so the label follows the finger.
	let dragging = $state<number | null>(null);
	let viewer = $state<HTMLDivElement>();
	let scroller = $state<HTMLDivElement>();

	let pdfView = $state<PdfView>();
	let pdfPage = $state<{ page: number; total: number } | null>(null);

	// Hides the browser's tabs and address bar too; not every browser allows it (iPhone Safari).
	let canFullscreen = $state(false);
	let fullscreen = $state(false);

	let picked = $state<Picked | null>(null);
	let pickTimer: ReturnType<typeof setTimeout> | undefined;

	let book: Book | null = null;
	let rendition: Rendition | null = null;

	const kind = $derived.by(() => {
		if (!file) return null;
		if (file.content_type === 'application/epub+zip' || /\.epub$/i.test(file.name)) return 'epub';
		if (file.content_type === 'application/pdf') return 'pdf';
		if (file.content_type.startsWith('text/')) return 'text';
		return 'other';
	});
	const colors = $derived({ color: readerPrefs.color, background: readerPrefs.background });
	const backdrop = $derived(
		readerPrefs.backdrop === 'photo'
			? readerPrefs.photoUrl && `url("${readerPrefs.photoUrl}")`
			: readerPrefs.backdrop === 'none'
				? null
				: READER_BACKDROPS[readerPrefs.backdrop]
	);
	let fonts: Promise<typeof import('./reader-fonts.js')> | null = null;
	const paged = $derived(kind === 'epub' || kind === 'text' || kind === 'pdf');
	// PDF pages are fixed pictures, so the bars float over them and the pages get the whole height.
	const floatingBars = $derived(kind === 'pdf' && readerPrefs.mode !== 'scroll');
	// Plain text has no pages to put side by side.
	const modes = $derived<ReaderMode[]>(
		kind === 'text' ? ['paged', 'scroll'] : ['paged', 'double', 'scroll']
	);

	onMount(async () => {
		readerPrefs.load();
		readerPrefs.loadPhoto();
		canFullscreen = document.fullscreenEnabled;
		fonts = import('./reader-fonts.js');
		fonts.then(({ installFonts }) => installFonts(document)).catch(() => {});
		try {
			file = await fileService.get(id);
			markRead(id);
			if (kind === 'epub') await openEpub(file.preview_url!);
			else if (kind === 'text') await openText(file.preview_url!);
		} catch {
			failed = true;
		}
		// The PDF view reports when it is ready.
		if (kind !== 'pdf') loading = false;
	});

	onDestroy(() => {
		book?.destroy();
		// Also runs during server rendering, where there is no document.
		if (browser && document.fullscreenElement) document.exitFullscreen().catch(() => {});
	});

	// Waits for the selection to settle, then offers to translate it; book frames are offset onto the page.
	function onSelectionChange(win: Window) {
		// Phones and tablets already offer translation in their own selection menu.
		if (!matchMedia('(pointer: fine)').matches) return;
		clearTimeout(pickTimer);
		pickTimer = setTimeout(() => {
			const selection = win.getSelection();
			const text = selection?.toString().trim() ?? '';
			if (!selection?.rangeCount || !text) {
				picked = null;
				return;
			}
			const rect = selection.getRangeAt(0).getBoundingClientRect();
			const frame = win.frameElement?.getBoundingClientRect();
			picked = {
				text: text.slice(0, 2000),
				rect: frame
					? new DOMRect(rect.x + frame.x, rect.y + frame.y, rect.width, rect.height)
					: rect
			};
		}, 250);
	}

	function toggleFullscreen() {
		if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
		else document.documentElement.requestFullscreen().catch(() => {});
	}

	async function openEpub(url: string) {
		const { default: ePub } = await import('epubjs');
		const data = await (await fetch(url)).arrayBuffer();
		await tick();
		book = ePub(data);
		await render(savedPosition(id) ?? undefined);
		toc = epubToc((await book.loaded.navigation).toc);
		// Exact percentages need the whole book laid out, so they come in after it opens.
		book.locations.generate(1600).then(() => {
			const cfi = rendition?.location?.start.cfi;
			if (cfi) percent = book!.locations.percentageFromCfi(cfi);
		});
	}

	// The scrolling and paged layouts need different renderers, so switching starts a new one.
	async function render(cfi?: string) {
		rendition?.destroy();
		const scrolled = readerPrefs.mode === 'scroll';
		rendition = book!.renderTo(viewer!, {
			width: '100%',
			height: '100%',
			flow: scrolled ? 'scrolled' : 'paginated',
			manager: scrolled ? 'continuous' : 'default',
			spread: readerPrefs.mode === 'double' ? 'auto' : 'none',
			minSpreadWidth: SPREAD_MIN_WIDTH,
			allowScriptedContent: false
		});
		applyStyle();
		// Opening a saved spot first lands on its chapter's start; only save once it got there.
		let arrived = false;
		rendition.on('relocated', (location: { start: { cfi: string; percentage: number } }) => {
			if (arrived) savePosition(id, location.start.cfi);
			percent = book!.locations.length()
				? book!.locations.percentageFromCfi(location.start.cfi)
				: location.start.percentage;
		});
		rendition.on('keyup', onKey);
		rendition.hooks.content.register((contents: { window: Window; document: Document }) => {
			fonts?.then(({ installFonts }) => installFonts(contents.document)).catch(() => {});
			contents.document.addEventListener('selectionchange', () =>
				onSelectionChange(contents.window)
			);
		});
		rendition.on('click', () => {
			if (readerPrefs.mode === 'scroll') barsShown = !barsShown;
		});
		await rendition.display(cfi);
		arrived = true;
	}

	// Two pages need a wide screen, so narrow ones skip that step.
	function cycleMode() {
		const usable = modes.filter((mode) => mode !== 'double' || innerWidth >= SPREAD_MIN_WIDTH);
		setMode(usable[(usable.indexOf(readerPrefs.mode) + 1) % usable.length]);
	}

	async function setMode(mode: ReaderMode) {
		if (readerPrefs.mode === mode) return;
		const cfi = rendition?.location?.start.cfi;
		readerPrefs.mode = mode;
		readerPrefs.save();
		// The two-page layout widens the book's frame, so render once it has its new size.
		await tick();
		if (book) render(cfi);
	}

	async function openText(url: string) {
		text = await (await fetch(url)).text();
		const ratio = Number(savedPosition(id) ?? 0);
		requestAnimationFrame(() => {
			if (!scroller) return;
			scroller.scrollTop = ratio * (scroller.scrollHeight - scroller.clientHeight);
			onScroll();
		});
	}

	function applyStyle() {
		if (!rendition) return;
		rendition.themes.override('color', colors.color, true);
		// A see-through page lets the chosen texture or photo show behind the text.
		rendition.themes.override('background', backdrop ? 'transparent' : colors.background, true);
		rendition.themes.font(READER_FONTS[readerPrefs.font].family);
		rendition.themes.fontSize(`${readerPrefs.fontSize}px`);
	}

	$effect(() => {
		void [colors, backdrop, readerPrefs.font, readerPrefs.fontSize];
		applyStyle();
	});

	function turn(step: 1 | -1) {
		if (pdfView) pdfView.turn(step);
		else if (rendition) {
			if (step > 0) rendition.next();
			else rendition.prev();
		} else if (scroller) {
			scroller.scrollBy({ top: step * scroller.clientHeight * 0.9, behavior: 'smooth' });
		}
	}

	function onKey(event: KeyboardEvent) {
		if (event.key === 'ArrowRight' || event.key === 'PageDown') turn(1);
		else if (event.key === 'ArrowLeft' || event.key === 'PageUp') turn(-1);
	}

	function onScroll() {
		if (!scroller) return;
		const range = scroller.scrollHeight - scroller.clientHeight;
		const ratio = range > 0 ? scroller.scrollTop / range : 1;
		percent = ratio;
		savePosition(id, String(ratio));
	}

	// Tap the sides to turn pages, the middle to show or hide the bars; swipe sideways to turn.
	let touchX = 0;
	function onPointerDown(event: PointerEvent) {
		touchX = event.clientX;
	}
	function onPointerUp(event: PointerEvent) {
		const moved = event.clientX - touchX;
		if (Math.abs(moved) > 40) return turn(moved < 0 ? 1 : -1);
		const width = (event.currentTarget as HTMLElement).clientWidth;
		const x = event.clientX / width;
		if (x < 0.3) turn(-1);
		else if (x > 0.7) turn(1);
		else barsShown = !barsShown;
	}

	function onTextTap(event: MouseEvent) {
		const x = event.clientX / (event.currentTarget as HTMLElement).clientWidth;
		if (readerPrefs.mode !== 'scroll' && x < 0.3) turn(-1);
		else if (readerPrefs.mode !== 'scroll' && x > 0.7) turn(1);
		else barsShown = !barsShown;
	}

	function seek(value: number) {
		if (pdfView && pdfPage) pdfView.goTo(Math.round(value * (pdfPage.total - 1)) + 1);
		else if (book?.locations.length()) rendition?.display(book.locations.cfiFromPercentage(value));
		else if (scroller) {
			scroller.scrollTop = value * (scroller.scrollHeight - scroller.clientHeight);
		}
	}

	const progressLabel = $derived.by(() => {
		const value = dragging ?? percent ?? 0;
		if (!pdfPage) return `${Math.round(value * 100)}%`;
		const page = dragging === null ? pdfPage.page : Math.round(value * (pdfPage.total - 1)) + 1;
		return `${page} / ${pdfPage.total}`;
	});

	function epubToc(items: NavItem[]): TocItem[] {
		return items.map((item) => ({
			key: item.id,
			label: item.label.trim(),
			go: () => rendition?.display(item.href),
			subitems: epubToc(item.subitems ?? [])
		}));
	}

	function pick(item: TocItem) {
		tocOpen = false;
		item.go();
	}

	function jumpToPage(event: SubmitEvent) {
		event.preventDefault();
		const page = Number(pageInput);
		if (!page || !pdfView) return;
		pdfView.goTo(page);
		pageInput = '';
		tocOpen = false;
	}

	function back() {
		if (history.length > 1) history.back();
		else goto(resolve('/user/documents'));
	}

	const modeLabels: Record<ReaderMode, () => string> = {
		paged: () => m['reader.paged']({}),
		double: () => m['reader.double']({}),
		scroll: () => m['reader.scroll']({})
	};
	const modeIcons = { paged: RectangleVertical, double: BookOpen, scroll: ScrollText };
</script>

<svelte:window onkeyup={onKey} />
<svelte:document
	onfullscreenchange={() => (fullscreen = !!document.fullscreenElement)}
	onselectionchange={() => onSelectionChange(window)}
/>

{#snippet items(list: TocItem[], depth: number)}
	{#each list as item (item.key)}
		<button
			class="block w-full truncate rounded-sm py-1.5 pr-2 text-left text-sm hover:bg-accent"
			style="padding-left: {0.5 + depth}rem"
			onclick={() => pick(item)}
		>
			{item.label}
		</button>
		{#if item.subitems.length}{@render items(item.subitems, depth + 1)}{/if}
	{/each}
{/snippet}

<div
	data-swipe-ignore
	class="fixed inset-0 z-50 flex flex-col"
	style:background={paged ? colors.background : undefined}
	style:color={paged ? colors.color : undefined}
	class:bg-background={!paged}
>
	{#if paged && backdrop}
		<!-- Behind everything in the reader; a photo is tinted with the background color to keep text readable. -->
		<div
			class="pointer-events-none absolute inset-0 -z-10 bg-cover bg-center"
			style:background-image={backdrop}
		></div>
		{#if readerPrefs.backdrop === 'photo'}
			<div
				class="pointer-events-none absolute inset-0 -z-10 opacity-75"
				style:background={colors.background}
			></div>
		{/if}
	{/if}
	<header
		class="flex h-12 shrink-0 items-center gap-1 border-b px-2 transition-opacity duration-200 {barsShown
			? ''
			: 'pointer-events-none opacity-0'} {floatingBars ? 'absolute inset-x-0 top-0 z-10' : ''}"
		style:border-color={paged ? `${colors.color}22` : undefined}
		style:background={floatingBars ? colors.background : undefined}
	>
		<button
			class="flex size-9 items-center justify-center rounded-full hover:bg-black/10"
			aria-label={m['reader.back']({})}
			onclick={back}
		>
			<ArrowLeft class="size-5" />
		</button>
		<p class="min-w-0 flex-1 truncate text-sm font-medium">{file?.name ?? ''}</p>

		{#if toc.length > 0 || pdfPage}
			<Popover.Root bind:open={tocOpen}>
				<Popover.Trigger
					class="flex size-9 items-center justify-center rounded-full hover:bg-black/10"
					aria-label={m['reader.contents']({})}
					title={m['reader.contents']({})}
				>
					<List class="size-5" />
				</Popover.Trigger>
				<Popover.Content
					onOpenAutoFocus={(event) => event.preventDefault()}
					class="z-60 flex max-h-[70dvh] w-72 flex-col rounded-md border bg-popover text-popover-foreground shadow-md outline-none"
					sideOffset={6}
					align="end"
				>
					{#if pdfPage}
						<form class="flex items-center gap-2 border-b p-2" onsubmit={jumpToPage}>
							<input
								type="number"
								inputmode="numeric"
								min="1"
								max={pdfPage.total}
								placeholder={m['reader.go_to_page']({ total: pdfPage.total })}
								aria-label={m['reader.go_to_page']({ total: pdfPage.total })}
								class="h-8 min-w-0 flex-1 rounded-md border bg-background px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
								bind:value={pageInput}
							/>
							<button
								type="submit"
								class="h-8 rounded-md bg-primary px-3 text-sm text-primary-foreground disabled:opacity-50"
								disabled={!pageInput}
							>
								{m['reader.go']({})}
							</button>
						</form>
					{/if}
					<div class="min-h-0 overflow-y-auto p-1">
						{#if toc.length > 0}
							{@render items(toc, 0)}
						{:else}
							<p class="p-3 text-center text-sm text-muted-foreground">
								{m['reader.no_contents']({})}
							</p>
						{/if}
					</div>
				</Popover.Content>
			</Popover.Root>
		{/if}

		{#if canFullscreen}
			{@const label = fullscreen ? m['reader.exit_fullscreen']({}) : m['reader.fullscreen']({})}
			<button
				class="flex size-9 items-center justify-center rounded-full hover:bg-black/10"
				aria-label={label}
				title={label}
				onclick={toggleFullscreen}
			>
				{#if fullscreen}<Minimize class="size-5" />{:else}<Maximize class="size-5" />{/if}
			</button>
		{/if}

		{#if paged}
			{@const ModeIcon = modeIcons[readerPrefs.mode]}
			{@const modeLabel = `${m['reader.layout']({})}: ${modeLabels[readerPrefs.mode]()}`}
			<button
				class="flex size-9 items-center justify-center rounded-full hover:bg-black/10"
				aria-label={modeLabel}
				title={modeLabel}
				onclick={cycleMode}
			>
				<ModeIcon class="size-5" />
			</button>
			<Popover.Root>
				<Popover.Trigger
					class="flex size-9 items-center justify-center rounded-full hover:bg-black/10"
					aria-label={m['reader.settings']({})}
					title={m['reader.settings']({})}
				>
					<ALargeSmall class="size-5" />
				</Popover.Trigger>
				<Popover.Content
					class="z-60 max-h-[min(36rem,calc(100dvh-5rem))] w-72 overflow-y-auto rounded-md border bg-popover p-4 text-popover-foreground shadow-md outline-none"
					sideOffset={6}
					align="end"
				>
					<ReaderSettings pdf={kind === 'pdf'} />
				</Popover.Content>
			</Popover.Root>
		{/if}
		{#if file}
			<FileMenu
				{file}
				class="size-9 hover:bg-black/10 data-[state=open]:bg-black/10"
				iconClass="size-5"
				shareButton
				onChanged={(changed) => (file = { ...file!, ...changed })}
				onDeleted={back}
			/>
		{/if}
	</header>

	<main class="relative min-h-0 flex-1">
		{#if loading}
			<div class="absolute inset-0 flex items-center justify-center">
				<LoaderCircle class="size-6 animate-spin opacity-60" />
			</div>
		{/if}

		{#if failed}
			<p class="p-6 text-center text-sm text-destructive">{m['reader.failed']({})}</p>
		{:else if kind === 'pdf'}
			<PdfView
				bind:this={pdfView}
				url={file!.preview_url!}
				mode={readerPrefs.mode}
				ink={readerPrefs.recolorsPdf ? readerPrefs.color : null}
				start={Number(savedPosition(id)) || 1}
				onReady={(broken) => {
					failed = broken;
					loading = false;
				}}
				onPage={(page, total) => {
					pdfPage = { page, total };
					percent = total > 1 ? (page - 1) / (total - 1) : 1;
					savePosition(id, String(page));
				}}
				onToggleBars={() => (barsShown = !barsShown)}
				onOutline={(items) => (toc = items)}
			/>
		{:else if kind === 'other' && file}
			<div class="flex h-full flex-col items-center justify-center gap-4 p-6 text-center">
				<p class="text-sm text-muted-foreground">{m['reader.unsupported']({})}</p>
				<a
					href={file.preview_url}
					target="_blank"
					rel="noopener"
					class="inline-flex items-center gap-2 rounded-md border px-4 py-2 text-sm hover:bg-accent"
				>
					<Download class="size-4" />
					{m['reader.open_file']({})}
				</a>
			</div>
		{/if}

		{#if kind === 'epub' || kind === null}
			<div
				class="absolute inset-x-4 inset-y-3 {readerPrefs.mode === 'double'
					? 'sm:inset-x-[max(1rem,calc(50%-36rem))]'
					: 'sm:inset-x-[max(1rem,calc(50%-22rem))]'}"
			>
				<div bind:this={viewer} class="size-full"></div>
			</div>
			{#if kind === 'epub' && readerPrefs.mode !== 'scroll'}
				<!-- Sits over the book's iframe so taps and swipes reach the page. -->
				<div
					class="absolute inset-0 touch-pan-y"
					role="presentation"
					onpointerdown={onPointerDown}
					onpointerup={onPointerUp}
				></div>
			{/if}
		{:else if kind === 'text'}
			<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
			<div
				bind:this={scroller}
				class="absolute inset-0 overflow-y-auto"
				onscroll={onScroll}
				onclick={onTextTap}
			>
				<pre
					class="mx-auto max-w-2xl px-5 py-6 leading-relaxed break-words whitespace-pre-wrap"
					style:font-family={READER_FONTS[readerPrefs.font].family}
					style:font-size="{readerPrefs.fontSize}px">{text}</pre>
			</div>
		{/if}
	</main>

	{#if paged && percent !== null}
		<footer
			class="flex h-11 shrink-0 items-center gap-3 px-4 text-xs transition-opacity duration-200 {barsShown
				? ''
				: 'pointer-events-none opacity-0'} {floatingBars ? 'absolute inset-x-0 bottom-0 z-10' : ''}"
			style:background={floatingBars ? colors.background : undefined}
		>
			<input
				type="range"
				min="0"
				max="1"
				step="0.001"
				value={percent}
				aria-label={m['reader.progress']({})}
				class="media-range reader-range min-w-0 flex-1"
				style="--progress: {(dragging ?? percent) * 100}%"
				oninput={(event) => {
					dragging = Number(event.currentTarget.value);
					// PDF pages and plain text follow the thumb; a book waits for the release to lay out once.
					if (pdfView || scroller) seek(dragging);
				}}
				onchange={(event) => {
					seek(Number(event.currentTarget.value));
					dragging = null;
				}}
			/>
			<span class="min-w-10 text-right tabular-nums opacity-70">{progressLabel}</span>
		</footer>
	{/if}
	<TranslatePopup selection={picked} />
</div>
