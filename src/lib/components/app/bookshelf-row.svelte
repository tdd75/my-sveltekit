<script lang="ts">
	import type { Snippet } from 'svelte';
	import { SvelteSet } from 'svelte/reactivity';
	import type { StoredFile } from '#lib/services/file.js';

	let {
		title,
		subtitle = '',
		href,
		books,
		bookHref,
		empty,
		icon
	}: {
		title: string;
		subtitle?: string;
		/** Where the shelf's name leads. */
		href?: string;
		books: StoredFile[];
		bookHref: (file: StoredFile) => string;
		empty: string;
		icon?: Snippet;
	} = $props();

	// Books without a cover show a cloth spine; color, height and thickness come steadily from the id.
	const CLOTH = [
		'#7b2d26',
		'#1f4e5f',
		'#2f5233',
		'#8a6d1d',
		'#33365f',
		'#5c3d2e',
		'#6d214f',
		'#264653'
	];

	function spine(file: StoredFile) {
		return {
			color: CLOTH[file.id % CLOTH.length],
			height: 82 + ((file.id * 7) % 16),
			width: 30 + ((file.id * 5) % 14)
		};
	}

	// A cover keeps a book-shaped space until it has loaded, so the row doesn't jump as covers arrive.
	const loaded = new SvelteSet<number>();

	function titleOf(file: StoredFile) {
		return file.name.replace(/\.[^.]+$/, '');
	}
</script>

<section class="space-y-2">
	<div class="flex items-baseline gap-2">
		{#if href}
			<a {href} class="flex min-w-0 items-center gap-2 font-semibold hover:underline">
				{@render icon?.()}
				<span class="truncate">{title}</span>
			</a>
		{:else}
			<h2 class="flex min-w-0 items-center gap-2 font-semibold">
				{@render icon?.()}
				<span class="truncate">{title}</span>
			</h2>
		{/if}
		{#if subtitle}<span class="shrink-0 text-xs text-muted-foreground">{subtitle}</span>{/if}
	</div>

	<!-- One compartment of a wooden bookcase: side boards, a back panel and the plank the books stand on. -->
	<div
		class="rounded-md bg-linear-to-b from-[#a8743f] to-[#8a5a2e] px-2.5 pt-2.5 shadow-md dark:from-[#5a3a1f] dark:to-[#472d17]"
	>
		<div
			class="flex h-40 items-end gap-1 overflow-x-auto rounded-t-sm bg-[#efe3cf] px-4 pt-3 shadow-[inset_0_10px_14px_-8px_rgba(0,0,0,0.45),inset_8px_0_10px_-8px_rgba(0,0,0,0.3),inset_-8px_0_10px_-8px_rgba(0,0,0,0.3)] sm:h-48 dark:bg-[#2b221b]"
		>
			{#each books as book (book.id)}
				<a
					href={bookHref(book)}
					title={book.name}
					class="flex h-full shrink-0 items-end transition-transform duration-200 hover:-translate-y-1.5"
				>
					{#if book.thumbnail_url}
						<span class="flex h-[90%] items-stretch">
							<span
								class="relative overflow-hidden rounded-l-[1px] rounded-r-[3px] shadow-[3px_2px_6px_rgba(0,0,0,0.4)] {loaded.has(
									book.id
								)
									? ''
									: 'aspect-[2/3] bg-stone-400/40'}"
							>
								<img
									src={book.thumbnail_url}
									alt={book.name}
									loading="lazy"
									class="h-full w-auto max-w-32 object-cover transition-opacity duration-300 {loaded.has(
										book.id
									)
										? ''
										: 'absolute inset-0 opacity-0'}"
									onload={() => loaded.add(book.id)}
								/>
								<!-- Light falling across the hinge, so the cover reads as a bound book. -->
								<span
									class="pointer-events-none absolute inset-y-0 left-0 w-3 bg-linear-to-r from-black/40 via-white/25 to-transparent"
								></span>
							</span>
							<!-- Page edges peeking out on the right. -->
							<span
								class="my-[3px] w-[3px] rounded-r-sm bg-[repeating-linear-gradient(90deg,#f4f1ea_0,#f4f1ea_1px,#d8d2c4_1px,#d8d2c4_2px)]"
							></span>
						</span>
					{:else}
						{@const look = spine(book)}
						<span
							class="relative flex flex-col items-center justify-between overflow-hidden rounded-[3px] py-3 shadow-[2px_2px_5px_rgba(0,0,0,0.4)]"
							style:width="{look.width}px"
							style:height="{look.height}%"
							style:background-color={look.color}
						>
							<!-- Rounded spine shading. -->
							<span
								class="pointer-events-none absolute inset-0 bg-[linear-gradient(90deg,rgba(0,0,0,0.4),rgba(255,255,255,0.18)_30%,rgba(0,0,0,0.08)_70%,rgba(0,0,0,0.4))]"
							></span>
							<span class="relative h-[2px] w-full bg-amber-300/60"></span>
							<span
								class="relative line-clamp-1 max-h-[70%] font-serif text-[11px] tracking-wide text-amber-50/90 [writing-mode:vertical-rl]"
							>
								{titleOf(book)}
							</span>
							<span class="relative h-[2px] w-full bg-amber-300/60"></span>
						</span>
					{/if}
				</a>
			{:else}
				<p class="w-full self-center text-center text-sm text-stone-500 dark:text-stone-400">
					{empty}
				</p>
			{/each}
		</div>
		<!-- The plank's front edge. -->
		<div
			class="-mx-2.5 h-4 rounded-b-md border-t border-[#c99560] bg-linear-to-b from-[#b07a45] to-[#7a4e26] shadow-[0_6px_8px_-2px_rgba(0,0,0,0.35)] dark:border-[#7a5330] dark:from-[#6b4626] dark:to-[#4a2f18]"
		></div>
	</div>
</section>
