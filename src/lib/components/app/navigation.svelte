<script lang="ts">
	import { page } from '$app/state';
	import { Button } from '#lib/components/ui/button/index.js';
	import { afterNavigate, goto } from '$app/navigation';
	import { Dialog, DropdownMenu } from 'bits-ui';
	import {
		Folder,
		House,
		KeyRound,
		Languages,
		LogOut,
		Menu,
		ShieldCheck,
		SunMoon,
		User,
		X
	} from '@lucide/svelte';
	import { authService, isAdmin, type UserProfile } from '#lib/services/auth.js';
	import { authStore } from '#lib/stores/auth.svelte.js';
	import ThemeSwitcher from '#lib/components/app/theme-switcher.svelte';
	import { useUserProfile } from '#lib/hooks/use-user-profile.svelte.js';
	import { UserAvatar } from '#lib/components/app/user-avatar/index.js';
	import * as m from '#lib/paraglide/messages.js';
	import { locales, getLocale, setLocale } from '#lib/paraglide/runtime.js';

	let currentPath = $derived(page.url.pathname);
	let currentLocale = $derived(getLocale());

	const userProfileQuery = useUserProfile();
	const userProfile = $derived<UserProfile | null>(
		authStore.isAuthenticated && userProfileQuery.data ? userProfileQuery.data : null
	);

	function handleLocaleChange(locale: 'en' | 'vi') {
		setLocale(locale);
		window.location.reload();
	}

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

	async function handleLogout() {
		await authService.logout();
		authStore.setAuthenticated(false);
		await goto('/auth/login', { invalidateAll: true });
	}

	const isAuthenticated = $derived(authStore.isAuthenticated);

	function getDisplayName(profile: UserProfile | null): string {
		if (!profile) return '';
		const firstName = profile.first_name || '';
		const lastName = profile.last_name || '';
		if (firstName || lastName) {
			return `${firstName} ${lastName}`.trim();
		}
		return profile.email;
	}
</script>

<nav class="border-b bg-background">
	<div class="container mx-auto flex h-16 items-center justify-between px-4">
		<div class="flex items-center gap-2 md:gap-8">
			<button
				class="flex size-9 items-center justify-center rounded-md hover:bg-accent md:hidden"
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
			<ThemeSwitcher class="hidden md:flex" />

			<!-- Language Switcher -->
			<div class="hidden h-9 items-center space-x-1 rounded-md border bg-muted/50 p-1 md:flex">
				{#each locales as locale (locale)}
					<button
						onclick={() => handleLocaleChange(locale)}
						class="rounded px-2 py-1.25 text-xs font-medium uppercase transition-colors hover:bg-background"
						class:bg-background={currentLocale === locale}
						class:text-foreground={currentLocale === locale}
						class:text-muted-foreground={currentLocale !== locale}
					>
						{locale}
					</button>
				{/each}
			</div>

			{#if isAuthenticated}
				<div class="relative inline-block">
					<DropdownMenu.Root>
						<DropdownMenu.Trigger>
							{#snippet child({ props })}
								<button
									{...props}
									class="cursor-pointer rounded-full transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none"
									aria-label={m['nav.account_menu']({})}
								>
									{#if userProfile}
										<UserAvatar profile={userProfile} class="h-10 w-10" />
									{:else}
										<span
											class="flex h-10 w-10 items-center justify-center rounded-full bg-primary text-primary-foreground"
										>
											<User class="h-5 w-5" />
										</span>
									{/if}
								</button>
							{/snippet}
						</DropdownMenu.Trigger>
						<DropdownMenu.Content
							class="z-50 min-w-64 rounded-md border bg-popover p-0 text-popover-foreground shadow-md outline-none"
							sideOffset={5}
							align="end"
						>
							{#if userProfile}
								<div class="border-b px-4 py-3">
									<div class="flex items-center gap-3">
										<UserAvatar profile={userProfile} class="h-10 w-10 text-sm font-semibold" />
										<div class="flex flex-col overflow-hidden">
											<p class="truncate text-sm font-medium">
												{getDisplayName(userProfile)}
											</p>
											<p class="truncate text-xs text-muted-foreground">
												{userProfile.email}
											</p>
										</div>
									</div>
								</div>
							{/if}
							<div class="p-1">
								<DropdownMenu.Item
									class="relative flex cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 text-sm transition-colors outline-none select-none hover:bg-accent hover:text-accent-foreground data-disabled:pointer-events-none data-disabled:opacity-50"
									onclick={() => goto('/user/profile')}
								>
									<User class="h-4 w-4" />
									{m['nav.profile']({})}
								</DropdownMenu.Item>
								<DropdownMenu.Item
									class="relative flex cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 text-sm transition-colors outline-none select-none hover:bg-accent hover:text-accent-foreground data-disabled:pointer-events-none data-disabled:opacity-50"
									onclick={() => goto('/user/change-password')}
								>
									<KeyRound class="h-4 w-4" />
									{m['nav.change_password']({})}
								</DropdownMenu.Item>
							</div>
							<div class="border-t p-1">
								<DropdownMenu.Item
									class="relative flex cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 text-sm text-destructive transition-colors outline-none select-none hover:bg-destructive/10 data-disabled:pointer-events-none data-disabled:opacity-50"
									onclick={handleLogout}
								>
									<LogOut class="h-4 w-4" />
									{m['nav.logout']({})}
								</DropdownMenu.Item>
							</div>
						</DropdownMenu.Content>
					</DropdownMenu.Root>
				</div>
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
	<a
		href={link.href}
		class="flex items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium transition-colors hover:bg-accent hover:text-accent-foreground"
		class:bg-accent={isActive(link.href)}
		class:text-accent-foreground={isActive(link.href)}
		onclick={() => (menuOpen = false)}
	>
		<Icon class="size-5" />
		{link.label}
	</a>
{/snippet}

<Dialog.Root bind:open={menuOpen}>
	<Dialog.Portal>
		<Dialog.Overlay
			class="fixed inset-0 z-50 bg-black/50 data-[state=open]:animate-in data-[state=open]:fade-in-0 md:hidden"
		/>
		<Dialog.Content
			class="fixed inset-y-0 left-0 z-50 flex w-72 max-w-[80vw] flex-col border-r bg-background shadow-xl outline-none data-[state=open]:animate-in data-[state=open]:slide-in-from-left md:hidden"
		>
			<div class="flex h-16 items-center justify-between border-b px-4">
				<Dialog.Title class="flex items-center gap-2 font-semibold">
					<img src="/svelte-logo.svg" alt="" class="size-7" />
					{m['nav.menu']({})}
				</Dialog.Title>
				<Dialog.Close
					class="flex size-9 items-center justify-center rounded-md hover:bg-accent"
					aria-label={m['nav.close_menu']({})}
				>
					<X class="size-5" />
				</Dialog.Close>
			</div>
			<nav class="flex flex-1 flex-col gap-1 p-3">
				{#each navLinks as link (link.href)}
					{@render drawerLink(link)}
				{/each}
			</nav>
			<div class="space-y-3 border-t p-3">
				<div class="flex items-center justify-between gap-3 px-3">
					<span class="flex items-center gap-3 text-sm font-medium">
						<SunMoon class="size-5" />
						{m['nav.theme']({})}
					</span>
					<ThemeSwitcher />
				</div>
				<div class="flex items-center justify-between gap-3 px-3">
					<span class="flex items-center gap-3 text-sm font-medium">
						<Languages class="size-5" />
						{m['nav.language']({})}
					</span>
					<div class="flex h-9 items-center gap-1 rounded-md border bg-muted/50 p-1">
						{#each locales as locale (locale)}
							<button
								onclick={() => handleLocaleChange(locale)}
								class="rounded px-2.5 py-1 text-xs font-medium uppercase transition-colors hover:bg-background"
								class:bg-background={currentLocale === locale}
								class:text-foreground={currentLocale === locale}
								class:text-muted-foreground={currentLocale !== locale}
							>
								{locale}
							</button>
						{/each}
					</div>
				</div>
			</div>
			{#if adminLink}
				<nav class="flex flex-col gap-1 border-t p-3">
					{@render drawerLink(adminLink)}
				</nav>
			{/if}
		</Dialog.Content>
	</Dialog.Portal>
</Dialog.Root>
