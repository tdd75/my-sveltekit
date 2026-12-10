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
		Minus,
		Plus,
		ScrollText
	} from '@lucide/svelte';
	import type { Book, NavItem, Rendition } from 'epubjs';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { fileService, type StoredFile } from '#lib/services/file.js';
	import {
		READER_FONTS,
		READER_THEMES,
		readerPrefs,
		markRead,
		savePosition,
		savedPosition,
		type ReaderMode,
		type TocItem,
		type ReaderTheme
	} from './reader-prefs.svelte.js';
	import * as m from '#lib/paraglide/messages.js';
	import PdfView from './pdf-view.svelte';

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

	let book: Book | null = null;
	let rendition: Rendition | null = null;

	const kind = $derived.by(() => {
		if (!file) return null;
		if (file.content_type === 'application/epub+zip' || /\.epub$/i.test(file.name)) return 'epub';
		if (file.content_type === 'application/pdf') return 'pdf';
		if (file.content_type.startsWith('text/')) return 'text';
		return 'other';
	});
	const colors = $derived(READER_THEMES[readerPrefs.theme]);
	const paged = $derived(kind === 'epub' || kind === 'text' || kind === 'pdf');

	onMount(async () => {
		readerPrefs.load();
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

	onDestroy(() => book?.destroy());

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
			spread: 'none',
			allowScriptedContent: false
		});
		applyStyle();
		rendition.on('relocated', (location: { start: { cfi: string; percentage: number } }) => {
			savePosition(id, location.start.cfi);
			percent = book!.locations.length()
				? book!.locations.percentageFromCfi(location.start.cfi)
				: location.start.percentage;
		});
		rendition.on('keyup', onKey);
		rendition.on('click', () => {
			if (readerPrefs.mode === 'scroll') barsShown = !barsShown;
		});
		await rendition.display(cfi);
	}

	function setMode(mode: ReaderMode) {
		if (readerPrefs.mode === mode) return;
		readerPrefs.mode = mode;
		readerPrefs.save();
		if (book) render(rendition?.location?.start.cfi);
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
		rendition.themes.override('background', colors.background, true);
		rendition.themes.font(READER_FONTS[readerPrefs.font]);
		rendition.themes.fontSize(`${readerPrefs.fontSize}%`);
	}

	$effect(() => {
		void [colors, readerPrefs.font, readerPrefs.fontSize];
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
		if (readerPrefs.mode === 'paged' && x < 0.3) turn(-1);
		else if (readerPrefs.mode === 'paged' && x > 0.7) turn(1);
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

	function setTheme(theme: ReaderTheme) {
		readerPrefs.theme = theme;
		readerPrefs.save();
	}

	const themeLabels: Record<ReaderTheme, () => string> = {
		light: () => m['reader.theme_light']({}),
		sepia: () => m['reader.theme_sepia']({}),
		dark: () => m['reader.theme_dark']({})
	};
</script>

<svelte:window onkeyup={onKey} />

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
	class="fixed inset-0 z-50 flex flex-col"
	style:background={paged ? colors.background : undefined}
	style:color={paged ? colors.color : undefined}
	class:bg-background={!paged}
>
	<header
		class="flex h-12 shrink-0 items-center gap-1 border-b px-2 transition-opacity duration-200 {barsShown
			? ''
			: 'pointer-events-none opacity-0'}"
		style:border-color={paged ? `${colors.color}22` : undefined}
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

		{#if paged}
			{@const nextMode = readerPrefs.mode === 'paged' ? 'scroll' : 'paged'}
			{@const modeLabel =
				nextMode === 'scroll' ? m['reader.switch_scroll']({}) : m['reader.switch_paged']({})}
			<button
				class="flex size-9 items-center justify-center rounded-full hover:bg-black/10"
				aria-label={modeLabel}
				title={modeLabel}
				onclick={() => setMode(nextMode)}
			>
				{#if nextMode === 'scroll'}
					<ScrollText class="size-5" />
				{:else}
					<BookOpen class="size-5" />
				{/if}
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
					class="z-60 w-64 space-y-4 rounded-md border bg-popover p-4 text-popover-foreground shadow-md outline-none"
					sideOffset={6}
					align="end"
				>
					{#if kind !== 'pdf'}
						<div class="flex items-center justify-between gap-2">
							<span class="text-sm">{m['reader.font_size']({})}</span>
							<div class="flex items-center gap-1">
								<button
									class="flex size-8 items-center justify-center rounded-md border hover:bg-accent"
									aria-label={m['reader.smaller']({})}
									onclick={() => readerPrefs.resize(-10)}
								>
									<Minus class="size-4" />
								</button>
								<span class="w-12 text-center text-sm tabular-nums">{readerPrefs.fontSize}%</span>
								<button
									class="flex size-8 items-center justify-center rounded-md border hover:bg-accent"
									aria-label={m['reader.larger']({})}
									onclick={() => readerPrefs.resize(10)}
								>
									<Plus class="size-4" />
								</button>
							</div>
						</div>
						<div class="grid grid-cols-2 gap-2">
							{#each ['paged', 'scroll'] as const as mode (mode)}
								<button
									class="rounded-md border py-1.5 text-sm {readerPrefs.mode === mode
										? 'border-primary ring-1 ring-primary'
										: 'hover:bg-accent'}"
									onclick={() => setMode(mode)}
								>
									{mode === 'paged' ? m['reader.paged']({}) : m['reader.scroll']({})}
								</button>
							{/each}
						</div>
						<div class="grid grid-cols-2 gap-2">
							{#each ['serif', 'sans'] as const as font (font)}
								<button
									class="rounded-md border py-1.5 text-sm {readerPrefs.font === font
										? 'border-primary ring-1 ring-primary'
										: 'hover:bg-accent'}"
									style:font-family={READER_FONTS[font]}
									onclick={() => {
										readerPrefs.font = font;
										readerPrefs.save();
									}}
								>
									{font === 'serif' ? m['reader.serif']({}) : m['reader.sans']({})}
								</button>
							{/each}
						</div>
					{/if}
					<div class="grid grid-cols-3 gap-2">
						{#each Object.entries(READER_THEMES) as [theme, swatch] (theme)}
							<button
								class="rounded-md border py-1.5 text-sm {readerPrefs.theme === theme
									? 'ring-2 ring-primary'
									: ''}"
								style:background={swatch.background}
								style:color={swatch.color}
								onclick={() => setTheme(theme as ReaderTheme)}
							>
								{themeLabels[theme as ReaderTheme]()}
							</button>
						{/each}
					</div>
				</Popover.Content>
			</Popover.Root>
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
				theme={readerPrefs.theme}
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
			<div class="absolute inset-x-4 inset-y-3 sm:inset-x-[max(1rem,calc(50%-22rem))]">
				<div bind:this={viewer} class="size-full"></div>
			</div>
			{#if kind === 'epub' && readerPrefs.mode === 'paged'}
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
					style:font-family={READER_FONTS[readerPrefs.font]}
					style:font-size="{readerPrefs.fontSize}%">{text}</pre>
			</div>
		{/if}
	</main>

	{#if paged && percent !== null}
		<footer
			class="flex h-11 shrink-0 items-center gap-3 px-4 text-xs transition-opacity duration-200 {barsShown
				? ''
				: 'pointer-events-none opacity-0'}"
		>
			<input
				type="range"
				min="0"
				max="1"
				step="0.001"
				value={percent}
				aria-label={m['reader.progress']({})}
				class="min-w-0 flex-1 accent-current"
				oninput={(event) => (dragging = Number(event.currentTarget.value))}
				onchange={(event) => {
					seek(Number(event.currentTarget.value));
					dragging = null;
				}}
			/>
			<span class="min-w-10 text-right tabular-nums opacity-70">{progressLabel}</span>
		</footer>
	{/if}
</div>
