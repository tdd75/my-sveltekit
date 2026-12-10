<script lang="ts">
	import { ImagePlus, Minus, Plus } from '@lucide/svelte';
	import PickFilesDialog from '#lib/components/app/pick-files-dialog.svelte';
	import { fileService } from '#lib/services/file.js';
	import * as m from '#lib/paraglide/messages.js';
	import {
		parseHex,
		BACKGROUND_COLORS,
		READER_BACKDROPS,
		READER_FONTS,
		READER_THEMES,
		TEXT_COLORS,
		readerPrefs,
		type ReaderBackdrop,
		type ReaderFont,
		type ReaderTheme
	} from './reader-prefs.svelte.js';

	let { pdf }: { pdf: boolean } = $props();

	let picking = $state(false);

	const themeLabels: Record<ReaderTheme, () => string> = {
		light: () => m['reader.theme_light']({}),
		sepia: () => m['reader.theme_sepia']({}),
		dark: () => m['reader.theme_dark']({}),
		black: () => m['reader.theme_black']({})
	};
	const backdropLabels: Record<Exclude<ReaderBackdrop, 'photo'>, () => string> = {
		none: () => m['reader.backdrop_none']({}),
		paper: () => m['reader.backdrop_paper']({}),
		linen: () => m['reader.backdrop_linen']({}),
		vignette: () => m['reader.backdrop_vignette']({}),
		dusk: () => m['reader.backdrop_dusk']({})
	};

	function fontLabel(font: ReaderFont) {
		if (font === 'serif') return m['reader.serif']({});
		if (font === 'sans') return m['reader.sans']({});
		return READER_FONTS[font].label!;
	}

	async function pickPhoto(ids: number[]) {
		readerPrefs.setBackdrop('photo', await fileService.get(ids[0]));
	}

	const chosen = 'ring-2 ring-primary ring-offset-1 ring-offset-popover';
	const swatch = 'size-7 shrink-0 rounded-full border';
	const tile = 'flex h-12 items-end justify-center overflow-hidden rounded-md border pb-1 text-xs';
</script>

{#snippet colorRow(label: string, colors: string[], value: string, onPick: (color: string) => void)}
	<div class="space-y-2">
		<div class="flex items-center justify-between gap-2">
			<p class="text-sm">{label}</p>
			<input
				class="h-7 w-24 rounded-md border bg-transparent px-2 font-mono text-xs uppercase outline-none focus-visible:ring-2 focus-visible:ring-ring"
				aria-label="{label} (hex)"
				spellcheck="false"
				maxlength="7"
				{value}
				oninput={(event) => {
					const color = parseHex(event.currentTarget.value);
					if (color) onPick(color);
				}}
				onblur={(event) => (event.currentTarget.value = value)}
				onkeydown={(event) => event.key === 'Enter' && event.currentTarget.blur()}
			/>
		</div>
		<div class="flex flex-wrap items-center gap-2">
			{#each colors as color (color)}
				<button
					class="{swatch} {value === color ? chosen : ''}"
					style:background={color}
					aria-label={color}
					title={color}
					onclick={() => onPick(color)}
				></button>
			{/each}
			<label
				class="{swatch} relative cursor-pointer bg-[conic-gradient(red,yellow,lime,cyan,blue,magenta,red)] {colors.includes(
					value
				)
					? ''
					: chosen}"
				title={m['reader.custom_color']({})}
			>
				<input
					type="color"
					class="absolute inset-0 size-full cursor-pointer opacity-0"
					aria-label={m['reader.custom_color']({})}
					{value}
					oninput={(event) => onPick(event.currentTarget.value)}
				/>
			</label>
		</div>
	</div>
{/snippet}

<div class="space-y-4">
	<!-- PDF pages keep their own type, so only books and plain text get these. -->
	{#if !pdf}
		<div class="flex items-center justify-between gap-2">
			<span class="text-sm">{m['reader.font_size']({})}</span>
			<div class="flex items-center gap-1">
				<button
					class="flex size-8 items-center justify-center rounded-md border hover:bg-accent"
					aria-label={m['reader.smaller']({})}
					onclick={() => readerPrefs.resize(-1)}
				>
					<Minus class="size-4" />
				</button>
				<span class="w-12 text-center text-sm tabular-nums">{readerPrefs.fontSize}px</span>
				<button
					class="flex size-8 items-center justify-center rounded-md border hover:bg-accent"
					aria-label={m['reader.larger']({})}
					onclick={() => readerPrefs.resize(1)}
				>
					<Plus class="size-4" />
				</button>
			</div>
		</div>

		<div class="space-y-2">
			<p class="text-sm">{m['reader.font_family']({})}</p>
			<div class="grid grid-cols-2 gap-2">
				{#each Object.keys(READER_FONTS) as ReaderFont[] as font (font)}
					<button
						class="truncate rounded-md border px-2 py-1.5 text-sm {readerPrefs.font === font
							? 'border-primary ring-1 ring-primary'
							: 'hover:bg-accent'}"
						style:font-family={READER_FONTS[font].family}
						onclick={() => {
							readerPrefs.font = font;
							readerPrefs.save();
						}}
					>
						{fontLabel(font)}
					</button>
				{/each}
			</div>
		</div>
	{/if}

	<div class="space-y-2">
		<p class="text-sm">{m['reader.themes']({})}</p>
		<div class="grid grid-cols-4 gap-2">
			{#each Object.entries(READER_THEMES) as [theme, pair] (theme)}
				<button
					class="rounded-md border py-1.5 text-sm {readerPrefs.theme === theme ? chosen : ''}"
					style:background={pair.background}
					style:color={pair.color}
					onclick={() => readerPrefs.setTheme(theme as ReaderTheme)}
				>
					{themeLabels[theme as ReaderTheme]()}
				</button>
			{/each}
		</div>
	</div>

	{@render colorRow(m['reader.text_color']({}), TEXT_COLORS, readerPrefs.color, (color) =>
		readerPrefs.setColors({ color })
	)}
	{@render colorRow(
		m['reader.background_color']({}),
		BACKGROUND_COLORS,
		readerPrefs.background,
		(background) => readerPrefs.setColors({ background })
	)}

	<div class="space-y-2">
		<p class="text-sm">{m['reader.background_image']({})}</p>
		<div class="grid grid-cols-3 gap-2">
			{#each Object.keys(backdropLabels) as Exclude<ReaderBackdrop, 'photo'>[] as backdrop (backdrop)}
				<button
					class="{tile} {readerPrefs.backdrop === backdrop ? chosen : ''}"
					style:background-color={readerPrefs.background}
					style:background-image={backdrop === 'none' ? undefined : READER_BACKDROPS[backdrop]}
					style:color={readerPrefs.color}
					onclick={() => readerPrefs.setBackdrop(backdrop)}
				>
					{backdropLabels[backdrop]()}
				</button>
			{/each}
			<button
				class="{tile} relative {readerPrefs.backdrop === 'photo' ? chosen : ''}"
				onclick={() => (picking = true)}
			>
				{#if readerPrefs.backdrop === 'photo' && readerPrefs.photoUrl}
					<img src={readerPrefs.photoUrl} alt="" class="absolute inset-0 size-full object-cover" />
				{:else}
					<ImagePlus class="absolute top-2 size-4 text-muted-foreground" />
				{/if}
				<span class="relative rounded bg-popover/80 px-1">{m['reader.pick_photo']({})}</span>
			</button>
		</div>
	</div>
</div>

<PickFilesDialog
	bind:open={picking}
	media="image"
	single
	title={m['reader.pick_photo_title']({})}
	submitLabel={m['reader.use_photo']({})}
	onPick={pickPhoto}
/>
