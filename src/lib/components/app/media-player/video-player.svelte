<script lang="ts">
	import { fly } from 'svelte/transition';
	import { Dialog } from 'bits-ui';
	import { player, titleOf } from '#lib/stores/player.svelte.js';
	import { formatBytes } from '#lib/utils.js';
	import * as m from '#lib/paraglide/messages.js';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import { ChevronLeft, ChevronRight, Maximize2, Minimize2, Pause, Play, X } from '@lucide/svelte';

	let duration = $state(0);

	const file = $derived(player.video);
	const full = $derived(file !== null && player.videoMode === 'full');
	const mini = $derived(file !== null && player.videoMode === 'mini');

	function toggleMini(event: MouseEvent) {
		const video = (event.currentTarget as HTMLElement)
			.closest('[role="region"]')
			?.querySelector('video');
		if (!video) return;
		if (video.paused) video.play().catch(() => {});
		else video.pause();
	}

	// Both players share the position, so switching size carries on where it left off.
	function resume(event: Event) {
		const video = event.currentTarget as HTMLVideoElement;
		if (player.videoTime > 0) video.currentTime = player.videoTime;
	}
</script>

{#snippet videoElement(classes: string, controls: boolean)}
	{#if file}
		{#key file.preview_url}
			<!-- A removed player fires `pause`, which must not count as the user pausing. -->
			<!-- svelte-ignore a11y_media_has_caption -->
			<video
				data-player
				src={file.preview_url}
				{controls}
				autoplay={!player.videoPaused}
				playsinline
				class={classes}
				bind:duration
				onplay={() => (player.videoPaused = false)}
				onpause={(event) => event.currentTarget.isConnected && (player.videoPaused = true)}
				onloadedmetadata={resume}
				ontimeupdate={(event) => (player.videoTime = event.currentTarget.currentTime)}
				onerror={() => player.recoverVideo()}
				onended={() => player.stepVideo(1)}
			></video>
		{/key}
	{/if}
{/snippet}

<Dialog.Root open={full} onOpenChange={(open) => !open && player.closeVideo()}>
	<Dialog.Portal>
		<Dialog.Overlay class="fixed inset-0 z-50 bg-black/80" />
		{#if full && file}
			<Dialog.Content
				class="fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] max-w-6xl -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-xl bg-black shadow-2xl outline-none"
				onOpenAutoFocus={(event) => event.preventDefault()}
			>
				<div class="flex items-center gap-1 px-4 py-3 text-white">
					<div class="min-w-0 flex-1 pr-2">
						<Dialog.Title class="truncate font-medium">{titleOf(file)}</Dialog.Title>
						<p class="text-xs text-white/60">
							{formatBytes(file.size)} · {new Date(file.created_at).toLocaleDateString(getLocale())}
						</p>
					</div>
					<button
						class="flex size-9 items-center justify-center rounded-full hover:bg-white/10 disabled:opacity-30"
						aria-label={m['media.previous']({})}
						disabled={player.videoIndex <= 0}
						onclick={() => player.stepVideo(-1)}
					>
						<ChevronLeft class="size-5" />
					</button>
					<button
						class="flex size-9 items-center justify-center rounded-full hover:bg-white/10 disabled:opacity-30"
						aria-label={m['media.next']({})}
						disabled={player.videoIndex < 0 || player.videoIndex >= player.videos.length - 1}
						onclick={() => player.stepVideo(1)}
					>
						<ChevronRight class="size-5" />
					</button>
					<button
						class="flex size-9 items-center justify-center rounded-full hover:bg-white/10"
						aria-label={m['media.minimize']({})}
						title={m['media.minimize']({})}
						onclick={() => (player.videoMode = 'mini')}
					>
						<Minimize2 class="size-4" />
					</button>
					<Dialog.Close
						class="flex size-9 items-center justify-center rounded-full hover:bg-white/10"
						aria-label={m['media.close']({})}
					>
						<X class="size-5" />
					</Dialog.Close>
				</div>
				<div class="flex min-h-0 flex-1 items-center justify-center">
					{#if player.videoError}
						<p class="p-16 text-white/70">{m['media.play_error']({})}</p>
					{:else}
						{@render videoElement('max-h-[calc(100dvh-7rem)] w-full', true)}
					{/if}
				</div>
			</Dialog.Content>
		{/if}
	</Dialog.Portal>
</Dialog.Root>

{#if mini && file}
	<div
		class="group fixed right-4 bottom-4 z-[45] mb-(--player-h) aspect-video w-72 max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl bg-black shadow-2xl ring-1 ring-white/10 sm:right-6 sm:w-80"
		role="region"
		aria-label={titleOf(file)}
		transition:fly={{ y: 24, duration: 180 }}
	>
		{#if player.videoError}
			<p class="flex size-full items-center justify-center p-4 text-center text-sm text-white/70">
				{m['media.play_error']({})}
			</p>
		{:else}
			{@render videoElement('size-full object-contain', false)}
		{/if}
		<div
			class="absolute inset-0 flex flex-col justify-between bg-gradient-to-b from-black/60 via-transparent to-black/60 text-white opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100"
		>
			<div class="flex items-center justify-between p-1.5">
				<button
					class="flex size-8 items-center justify-center rounded-full hover:bg-white/20"
					aria-label={m['media.expand']({})}
					title={m['media.expand']({})}
					onclick={() => (player.videoMode = 'full')}
				>
					<Maximize2 class="size-4" />
				</button>
				<button
					class="flex size-8 items-center justify-center rounded-full hover:bg-white/20"
					aria-label={m['media.close']({})}
					title={m['media.close']({})}
					onclick={() => player.closeVideo()}
				>
					<X class="size-4" />
				</button>
			</div>
			<button
				class="mx-auto flex size-11 items-center justify-center rounded-full bg-black/40 hover:bg-black/60"
				aria-label={player.videoPaused ? m['media.play']({}) : m['media.pause']({})}
				onclick={toggleMini}
			>
				{#if player.videoPaused}
					<Play class="ml-0.5 size-5 fill-current" />
				{:else}
					<Pause class="size-5 fill-current" />
				{/if}
			</button>
			<p class="truncate px-3 pb-2 text-xs font-medium">{titleOf(file)}</p>
		</div>
		<div class="absolute inset-x-0 bottom-0 h-0.5 bg-white/20">
			<div
				class="h-full bg-primary"
				style="width: {duration ? (player.videoTime / duration) * 100 : 0}%"
			></div>
		</div>
	</div>
{/if}
