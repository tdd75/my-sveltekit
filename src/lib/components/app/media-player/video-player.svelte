<script lang="ts">
	import { fly } from 'svelte/transition';
	import SubMenu from '#lib/components/app/sub-menu.svelte';
	import { Dialog } from 'bits-ui';
	import { player, titleOf } from '#lib/stores/player.svelte.js';
	import FileMenu from '../file-menu.svelte';
	import * as m from '#lib/paraglide/messages.js';
	import {
		Check,
		ChevronDown,
		ChevronRight,
		Gauge,
		Maximize2,
		Pause,
		Play,
		X
	} from '@lucide/svelte';
	import { DropdownMenu } from 'bits-ui';
	import { VIDEO_SPEEDS } from './video-seek.js';
	import VideoStage from './video-stage.svelte';

	let duration = $state(0);
	let fullscreen = $state(false);

	const speedLabel = (speed: number) => (speed === 1 ? m['media.normal_speed']({}) : `${speed}x`);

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
		{#key `${file.preview_url}|${player.videoCors}`}
			<!-- A removed player fires `pause`, which must not count as the user pausing. -->
			<!-- svelte-ignore a11y_media_has_caption -->
			<video
				data-player
				src={file.preview_url}
				crossorigin={player.videoCors ? 'anonymous' : undefined}
				{controls}
				autoplay={!player.videoPaused}
				playsinline
				class={classes}
				bind:duration
				onplay={() => (player.videoPaused = false)}
				onpause={(event) => event.currentTarget.isConnected && (player.videoPaused = true)}
				onloadedmetadata={resume}
				ontimeupdate={(event) => (player.videoTime = event.currentTarget.currentTime)}
				onerror={(event) => {
					// Storage without CORS for this site refuses `crossorigin`; play without it then.
					if ((event.currentTarget as HTMLVideoElement).crossOrigin !== null)
						player.videoCors = false;
					else player.recoverVideo();
				}}
				onended={() => player.stepVideo(1)}
			></video>
		{/key}
	{/if}
{/snippet}

{#snippet header()}
	{#if file}
		<div class="flex items-center gap-1 px-2 py-2 text-white sm:px-3">
			{#if fullscreen}
				<button
					class="flex size-10 shrink-0 items-center justify-center rounded-full hover:bg-white/10"
					aria-label={m['reader.exit_fullscreen']({})}
					title={m['reader.exit_fullscreen']({})}
					onclick={() => (fullscreen = false)}
				>
					<ChevronDown class="size-6" />
				</button>
			{:else}
				<Dialog.Close
					class="flex size-10 shrink-0 items-center justify-center rounded-full hover:bg-white/10"
					aria-label={m['media.close']({})}
					title={m['media.close']({})}
				>
					<X class="size-5" />
				</Dialog.Close>
			{/if}
			<div class="min-w-0 flex-1 px-1">
				<Dialog.Title class="truncate font-medium">{titleOf(file)}</Dialog.Title>
			</div>
			<FileMenu
				{file}
				class="size-10 hover:bg-white/10 data-[state=open]:bg-white/10"
				iconClass="size-5"
				shareButton
			>
				{#snippet items(item)}
					<SubMenu
						triggerClass="{item} data-[state=open]:bg-accent"
						contentClass="z-[60] min-w-36 rounded-md border bg-popover p-1 text-popover-foreground shadow-md outline-none"
					>
						{#snippet trigger()}
							<Gauge class="size-4" />
							{m['media.speed']({})}
							<span class="ml-auto text-xs text-muted-foreground tabular-nums">
								{speedLabel(player.videoSpeed)}
							</span>
							<ChevronRight class="size-4 text-muted-foreground" />
						{/snippet}
						{#each VIDEO_SPEEDS as speed (speed)}
							<DropdownMenu.Item class={item} onSelect={() => (player.videoSpeed = speed)}>
								{speedLabel(speed)}
								{#if player.videoSpeed === speed}<Check class="ml-auto size-4" />{/if}
							</DropdownMenu.Item>
						{/each}
					</SubMenu>
				{/snippet}
			</FileMenu>
		</div>
	{/if}
{/snippet}

<Dialog.Root open={full} onOpenChange={(open) => !open && player.closeVideo()}>
	<Dialog.Portal>
		<Dialog.Overlay class="fixed inset-0 z-50 bg-black/80" />
		{#if full && file}
			<!-- No transform while full screen, so a stage covering the window is placed by the window. -->
			<Dialog.Content
				class="fixed z-50 flex flex-col overflow-hidden bg-black outline-none {fullscreen
					? 'inset-0'
					: 'top-1/2 left-1/2 max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] max-w-6xl -translate-x-1/2 -translate-y-1/2 rounded-xl shadow-2xl'}"
				onOpenAutoFocus={(event) => event.preventDefault()}
			>
				{#if !fullscreen}{@render header()}{/if}
				<div class="flex min-h-0 flex-1 items-center justify-center">
					{#if player.videoError}
						<p class="p-16 text-white/70">{m['media.play_error']({})}</p>
					{:else}
						<VideoStage
							bind:fullscreen
							{header}
							hasPrevious={player.videoIndex > 0}
							hasNext={player.videoIndex >= 0 && player.videoIndex < player.videos.length - 1}
							onPrevious={() => player.stepVideo(-1)}
							onNext={() => player.stepVideo(1)}
						>
							{@render videoElement('max-h-[calc(100dvh-7rem)] w-full', false)}
						</VideoStage>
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
