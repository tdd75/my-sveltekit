<script lang="ts">
	import { ExternalLink, Languages, LoaderCircle, X } from '@lucide/svelte';
	import { untrack } from 'svelte';
	import * as m from '#lib/paraglide/messages.js';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import { TARGET_LANGUAGES, translate } from './translate.js';

	export type Picked = { text: string; rect: DOMRect };

	let { selection }: { selection: Picked | null } = $props();

	let shown = $state<Picked | null>(null);
	let phase = $state<'idle' | 'loading' | 'done' | 'failed'>('idle');
	let result = $state('');
	let download = $state<number | null>(null);
	let panel = $state<HTMLDivElement>();
	let target = $state(savedTarget());

	function savedTarget() {
		try {
			const saved = localStorage.getItem('reader.translate_to');
			if (saved && TARGET_LANGUAGES.includes(saved)) return saved;
		} catch {
			// storage unavailable
		}
		return getLocale();
	}

	function setTarget(language: string) {
		target = language;
		try {
			localStorage.setItem('reader.translate_to', language);
		} catch {
			// storage unavailable
		}
		run();
	}

	// Each language named in the page's language, e.g. "Tiếng Nhật".
	const names = new Intl.DisplayNames([getLocale()], { type: 'language' });

	// A new selection replaces the popup; clearing it closes only the not-yet-used button.
	$effect(() => {
		const next = selection;
		untrack(() => {
			if (next) {
				shown = next;
				phase = 'idle';
			} else if (phase === 'idle') shown = null;
		});
	});

	const position = $derived.by(() => {
		if (!shown) return null;
		const { rect } = shown;
		const width = Math.min(400, innerWidth - 16);
		const left = Math.min(
			Math.max(8, rect.left + rect.width / 2 - width / 2),
			innerWidth - width - 8
		);
		const below = rect.bottom + 8 < innerHeight - 240;
		return { left, width, top: below ? rect.bottom + 8 : rect.top - 8, below };
	});

	async function run() {
		if (!shown) return;
		const text = shown.text;
		const language = target;
		phase = 'loading';
		download = null;
		try {
			const translated = await translate(text, language, (loaded) => (download = loaded));
			if (shown?.text !== text || target !== language) return;
			result = translated;
			phase = 'done';
		} catch {
			if (shown?.text === text && target === language) phase = 'failed';
		}
	}

	function close() {
		shown = null;
		phase = 'idle';
	}

	function onPointerDown(event: PointerEvent) {
		if (phase !== 'idle' && panel && !panel.contains(event.target as Node)) close();
	}

	function onKeydown(event: KeyboardEvent) {
		if (event.key === 'Escape' && shown) close();
	}

	const googleUrl = $derived(
		shown
			? `https://translate.google.com/?sl=auto&tl=${target}&op=translate&text=${encodeURIComponent(shown.text)}`
			: ''
	);
</script>

<svelte:window onpointerdown={onPointerDown} onkeydown={onKeydown} />

{#if shown && position}
	<div
		bind:this={panel}
		class="fixed z-70 flex {position.below ? '' : '-translate-y-full'}"
		style:left="{position.left}px"
		style:top="{position.top}px"
		style:width="{position.width}px"
	>
		{#if phase === 'idle'}
			<!-- Keeps the selection: a click here must not clear it before the translation starts. -->
			<button
				class="mx-auto flex items-center gap-1.5 rounded-full border bg-popover px-3 py-1.5 text-sm text-popover-foreground shadow-md hover:bg-accent"
				onpointerdown={(event) => event.preventDefault()}
				onclick={run}
			>
				<Languages class="size-4" />
				{m['reader.translate']({})}
			</button>
		{:else}
			<div
				class="flex max-h-96 w-full flex-col rounded-lg border bg-popover text-sm text-popover-foreground shadow-lg"
			>
				<div class="flex items-center gap-2 border-b px-3 py-1.5">
					<Languages class="size-4 shrink-0 text-muted-foreground" />
					<select
						class="h-7 min-w-0 rounded-md bg-transparent pr-1 text-sm outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
						aria-label={m['reader.translate_to']({})}
						value={target}
						onchange={(event) => setTarget(event.currentTarget.value)}
					>
						{#each TARGET_LANGUAGES as language (language)}
							<option value={language}>{names.of(language)}</option>
						{/each}
					</select>
					<button
						class="ml-auto flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
						aria-label={m['files.close']({})}
						onclick={close}
					>
						<X class="size-4" />
					</button>
				</div>
				<div
					class="min-h-0 [scrollbar-width:thin] [scrollbar-color:var(--color-border)_transparent] space-y-2.5 overflow-y-auto px-3.5 py-3 text-base leading-relaxed"
				>
					{#if phase === 'loading'}
						<span class="flex items-center gap-2 text-muted-foreground">
							<LoaderCircle class="size-4 animate-spin" />
							{download !== null && download < 1
								? m['reader.translate_downloading']({ percent: Math.round(download * 100) })
								: m['reader.translating']({})}
						</span>
					{:else if phase === 'done'}
						{#each result.split('\n') as paragraph, index (index)}
							<p>{paragraph}</p>
						{/each}
					{:else}
						<p class="text-muted-foreground">{m['reader.translate_failed']({})}</p>
						<a
							href={googleUrl}
							target="_blank"
							rel="noopener noreferrer"
							class="inline-flex items-center gap-1.5 text-primary hover:underline"
						>
							<ExternalLink class="size-3.5" />
							{m['reader.open_google_translate']({})}
						</a>
					{/if}
				</div>
			</div>
		{/if}
	</div>
{/if}
