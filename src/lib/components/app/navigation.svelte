<script lang="ts">
	import { page } from '$app/state';
	import { Button } from '#lib/components/ui/button/index.js';
	import { afterNavigate } from '$app/navigation';
	import { Dialog } from 'bits-ui';
	import { fade, fly, scale } from 'svelte/transition';
	import { player, titleOf } from '#lib/stores/player.svelte.js';
	import { cubicOut } from 'svelte/easing';
	import {
		Clapperboard,
		FileText,
		Folder,
		Image,
		Menu,
		Music,
		ShieldCheck,
		Volume2,
		X
	} from '@lucide/svelte';
	import { isAdmin, type UserProfile } from '#lib/services/auth.js';
	import { authStore } from '#lib/stores/auth.svelte.js';
	import LanguageSwitcher from '#lib/components/app/language-switcher.svelte';
	import UserMenu from '#lib/components/app/user-menu.svelte';
	import { useUserProfile } from '#lib/hooks/use-user-profile.svelte.js';
	import * as m from '#lib/paraglide/messages.js';

	let currentPath = $derived(page.url.pathname);

	const userProfileQuery = useUserProfile();
	const userProfile = $derived<UserProfile | null>(
		authStore.isAuthenticated && userProfileQuery.data ? userProfileQuery.data : null
	);

	const navLinks = $derived([
		...(authStore.isAuthenticated
			? [
					{ href: '/user/files', label: m['nav.files']({}), icon: Folder },
					{ href: '/user/documents', label: m['media.documents']({}), icon: FileText },
					{ href: '/user/photos', label: m['media.photos']({}), icon: Image },
					{ href: '/user/music', label: m['media.music']({}), icon: Music },
					{ href: '/user/videos', label: m['media.videos']({}), icon: Clapperboard }
				]
			: [])
	]);
	// Kept apart from the main links so admin tools stand on their own.
	const adminLink = $derived(
		isAdmin(userProfile) ? { href: '/admin', label: m['admin.nav']({}), icon: ShieldCheck } : null
	);

	let menuOpen = $state(false);
	afterNavigate(() => (menuOpen = false));

	// On phones a swipe to the right opens the menu, unless it starts on something that uses
	// sideways drags itself (sliders, players, viewers, scrolling rows).
	let swipe: { x: number; y: number } | null = null;

	function usesSideways(target: EventTarget | null) {
		for (let node = target as HTMLElement | null; node; node = node.parentElement) {
			if (node.matches('input, video, [role="dialog"], [data-swipe-ignore]')) return true;
			if (node.scrollWidth > node.clientWidth && getComputedStyle(node).overflowX !== 'visible')
				return true;
		}
		return false;
	}

	function swipeStart(event: TouchEvent) {
		const touch = event.touches[0];
		swipe =
			event.touches.length === 1 &&
			isAuthenticated &&
			!menuOpen &&
			matchMedia('(max-width: 767px)').matches &&
			!usesSideways(event.target)
				? { x: touch.clientX, y: touch.clientY }
				: null;
	}

	function swipeMove(event: TouchEvent) {
		if (!swipe) return;
		const touch = event.touches[0];
		const dx = touch.clientX - swipe.x;
		const dy = Math.abs(touch.clientY - swipe.y);
		if (dy > 40 || dx < -10) swipe = null;
		else if (dx > 70 && dy < dx / 2) {
			swipe = null;
			menuOpen = true;
		}
	}

	function isActive(href: string) {
		return currentPath.startsWith(href);
	}

	const isAuthenticated = $derived(authStore.isAuthenticated);
</script>

<svelte:window
	ontouchstart={swipeStart}
	ontouchmove={swipeMove}
	ontouchend={() => (swipe = null)}
/>

<nav class="border-b bg-background">
	<div class="app-container flex h-16 items-center justify-between">
		<div class="flex items-center gap-2 md:gap-8">
			{#if isAuthenticated}
				<button
					class="-ml-2 flex size-9 items-center justify-center rounded-lg hover:bg-accent md:hidden"
					aria-label={m['nav.open_menu']({})}
					onclick={() => (menuOpen = true)}
				>
					<Menu class="size-5" />
				</button>
			{/if}
			<a
				href={isAuthenticated ? '/user/files' : '/'}
				class="flex items-center gap-2"
				aria-label="Home"
			>
				<img src="/svelte-logo.svg" alt="Svelte Logo" class="h-8 w-8" />
			</a>

			{#if isAuthenticated}
				<div class="hidden items-center gap-1 md:flex">
					{#each adminLink ? [...navLinks, adminLink] : navLinks as link (link.href)}
						{#if link === adminLink}
							<span class="mx-2 h-5 w-px bg-border" aria-hidden="true"></span>
						{/if}
						<a
							href={link.href}
							class={link === adminLink
								? 'relative flex items-center gap-1.5 rounded-full border border-primary/30 bg-primary/10 px-3.5 py-1.5 text-sm font-semibold text-primary transition-colors hover:bg-primary/20'
								: 'relative flex items-center gap-1.5 rounded-md px-3 py-2 text-sm font-medium transition-colors hover:bg-accent hover:text-accent-foreground'}
							class:bg-accent={link !== adminLink && isActive(link.href)}
							class:text-accent-foreground={link !== adminLink && isActive(link.href)}
							class:bg-primary={link === adminLink && isActive(link.href)}
							class:text-primary-foreground={link === adminLink && isActive(link.href)}
						>
							<link.icon class="size-4" />
							{link.label}
							{@render playingBadge(link.href)}
						</a>
					{/each}
				</div>
			{/if}
		</div>

		<div class="flex items-center gap-2 md:gap-4">
			<LanguageSwitcher />

			{#if isAuthenticated}
				<UserMenu />
			{:else}
				<div class="flex space-x-2">
					<Button size="sm" href="/auth/login">{m['nav.login']({})}</Button>
				</div>
			{/if}
		</div>
	</div>
</nav>

{#snippet playingBadge(href: string)}
	{#if href === '/user/music' && player.playing}
		<span
			class="absolute -top-0.5 -right-1 flex text-primary"
			title={player.track ? titleOf(player.track) : undefined}
			transition:scale={{ duration: 150, start: 0.5 }}
		>
			<Volume2 class="size-3.5 animate-pulse" />
		</span>
	{/if}
{/snippet}

{#snippet railLink(link: { href: string; label: string; icon: typeof Folder }, index: number)}
	{@const Icon = link.icon}
	{@const active = isActive(link.href)}
	<a
		href={link.href}
		aria-current={active ? 'page' : undefined}
		aria-label={link.label}
		title={link.label}
		class={[
			'relative flex size-11 items-center justify-center rounded-xl transition-colors',
			active
				? 'bg-primary/10 text-primary'
				: 'text-muted-foreground hover:bg-accent hover:text-foreground'
		]}
		onclick={() => (menuOpen = false)}
		in:fly={{ x: -16, duration: 250, delay: 80 + index * 40, easing: cubicOut }}
	>
		{#if active}
			<span class="absolute top-2.5 -left-2.5 h-6 w-1 rounded-r-full bg-primary"></span>
		{/if}
		<Icon class="size-5" />
		{@render playingBadge(link.href)}
	</a>
{/snippet}

<Dialog.Root bind:open={menuOpen}>
	<Dialog.Portal>
		<Dialog.Overlay forceMount>
			{#snippet child({ props, open })}
				{#if open}
					<div
						{...props}
						class="fixed inset-0 z-50 bg-black/30 md:hidden"
						transition:fade={{ duration: 200 }}
					></div>
				{/if}
			{/snippet}
		</Dialog.Overlay>
		<Dialog.Content forceMount>
			{#snippet child({ props, open })}
				{#if open}
					<div
						{...props}
						class="fixed inset-y-0 left-0 z-50 flex w-16 flex-col items-center border-r bg-background pb-[env(safe-area-inset-bottom)] shadow-xl outline-none md:hidden"
						transition:fly={{ x: -64, duration: 250, easing: cubicOut }}
					>
						<Dialog.Title class="sr-only">{m['nav.menu']({})}</Dialog.Title>
						<div class="flex h-16 shrink-0 items-center">
							<Dialog.Close
								class="flex size-9 items-center justify-center rounded-lg hover:bg-accent"
								aria-label={m['nav.close_menu']({})}
							>
								<X class="size-5" />
							</Dialog.Close>
						</div>
						<nav class="flex flex-col items-center gap-2 pt-2">
							{#each navLinks as link, index (link.href)}
								{@render railLink(link, index)}
							{/each}
							{#if adminLink}
								<span class="my-1 h-px w-8 bg-border" aria-hidden="true"></span>
								{@render railLink(adminLink, navLinks.length)}
							{/if}
						</nav>
					</div>
				{/if}
			{/snippet}
		</Dialog.Content>
	</Dialog.Portal>
</Dialog.Root>
