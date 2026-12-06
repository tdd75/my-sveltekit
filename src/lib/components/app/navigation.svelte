<script lang="ts">
	import { page } from '$app/state';
	import { Button } from '#lib/components/ui/button/index.js';
	import { afterNavigate } from '$app/navigation';
	import { Dialog } from 'bits-ui';
	import { Folder, House, Menu, ShieldCheck, X } from '@lucide/svelte';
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
		{ href: '/', label: m['nav.home']({}), icon: House },
		...(authStore.isAuthenticated
			? [{ href: '/user/files', label: m['nav.files']({}), icon: Folder }]
			: [])
	]);
	// Kept apart from the main links so admin tools stand on their own.
	const adminLink = $derived(
		isAdmin(userProfile) ? { href: '/admin', label: m['admin.nav']({}), icon: ShieldCheck } : null
	);

	let menuOpen = $state(false);
	afterNavigate(() => (menuOpen = false));

	function isActive(href: string) {
		if (href === '/') {
			return currentPath === '/';
		}
		return currentPath.startsWith(href);
	}

	const isAuthenticated = $derived(authStore.isAuthenticated);
</script>

<nav class="border-b bg-background">
	<div class="app-container flex h-16 items-center justify-between">
		<div class="flex items-center gap-2 md:gap-8">
			<button
				class="-ml-2 flex size-9 items-center justify-center rounded-lg hover:bg-accent md:hidden"
				aria-label={m['nav.open_menu']({})}
				onclick={() => (menuOpen = true)}
			>
				<Menu class="size-5" />
			</button>
			<a data-sveltekit-reload href="/" class="flex items-center gap-2" aria-label="Home">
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
							class="flex items-center gap-1.5 rounded-md px-3 py-2 text-sm font-medium transition-colors hover:bg-accent hover:text-accent-foreground"
							class:bg-accent={isActive(link.href)}
							class:text-accent-foreground={isActive(link.href)}
						>
							{#if link === adminLink}<ShieldCheck class="size-4" />{/if}
							{link.label}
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

{#snippet drawerLink(link: { href: string; label: string; icon: typeof House })}
	{@const Icon = link.icon}
	{@const active = isActive(link.href)}
	<a
		href={link.href}
		aria-current={active ? 'page' : undefined}
		class={[
			'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-all duration-200',
			active
				? 'bg-background text-foreground shadow-sm ring-1 ring-border/60'
				: 'text-muted-foreground hover:bg-background/70 hover:text-foreground'
		]}
		onclick={() => (menuOpen = false)}
	>
		<Icon class={['size-5 transition-colors', active && 'text-primary']} />
		{link.label}
	</a>
{/snippet}

<Dialog.Root bind:open={menuOpen}>
	<Dialog.Portal>
		<Dialog.Overlay
			class="fixed inset-0 z-50 bg-black/50 data-[state=open]:animate-in data-[state=open]:fade-in-0 md:hidden"
		/>
		<Dialog.Content
			class="fixed inset-y-2 left-2 z-50 flex w-72 max-w-[80vw] flex-col rounded-2xl border bg-muted p-1 shadow-xl outline-none data-[state=open]:animate-in data-[state=open]:slide-in-from-left md:hidden"
		>
			<div class="flex h-14 items-center justify-between pr-2 pl-4">
				<Dialog.Title class="flex items-center gap-2 font-semibold">
					<img src="/svelte-logo.svg" alt="" class="size-7" />
					{m['nav.menu']({})}
				</Dialog.Title>
				<Dialog.Close
					class="flex size-9 items-center justify-center rounded-lg hover:bg-background/70"
					aria-label={m['nav.close_menu']({})}
				>
					<X class="size-5" />
				</Dialog.Close>
			</div>
			<nav class="flex flex-1 flex-col gap-1 p-2">
				{#each navLinks as link (link.href)}
					{@render drawerLink(link)}
				{/each}
			</nav>
			{#if adminLink}
				<nav class="flex flex-col gap-1 p-2">
					{@render drawerLink(adminLink)}
				</nav>
			{/if}
		</Dialog.Content>
	</Dialog.Portal>
</Dialog.Root>
