<script lang="ts">
	import { page } from '$app/state';
	import { afterNavigate, goto } from '$app/navigation';
	import { Dialog } from 'bits-ui';
	import { ArrowLeft, LayoutDashboard, LogOut, Menu, ShieldCheck, Users, X } from '@lucide/svelte';
	import { UserAvatar } from '#lib/components/app/user-avatar/index.js';
	import { useUserProfile } from '#lib/hooks/use-user-profile.svelte.js';
	import { authService } from '#lib/services/auth.js';
	import { authStore } from '#lib/stores/auth.svelte.js';
	import ThemeSwitcher from '#lib/components/app/theme-switcher.svelte';
	import * as m from '#lib/paraglide/messages.js';

	let { children } = $props();

	const me = useUserProfile();
	const links = [
		{ href: '/admin', label: m['admin.overview']({}), icon: LayoutDashboard },
		{ href: '/admin/users', label: m['admin.users_title']({}), icon: Users }
	];

	let menuOpen = $state(false);
	afterNavigate(() => (menuOpen = false));

	function isActive(href: string) {
		const path = page.url.pathname.replace(/\/$/, '');
		return href === '/admin' ? path === '/admin' : path.startsWith(href);
	}

	async function logout() {
		await authService.logout();
		authStore.setAuthenticated(false);
		await goto('/auth/login', { invalidateAll: true });
	}
</script>

{#snippet sidebar()}
	<div class="flex h-16 shrink-0 items-center gap-2 border-b px-4 font-semibold">
		<ShieldCheck class="size-5 text-primary" />
		{m['admin.panel']({})}
	</div>
	<nav class="flex flex-1 flex-col gap-1 p-3">
		{#each links as link (link.href)}
			{@const Icon = link.icon}
			<a
				href={link.href}
				class="flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors hover:bg-accent hover:text-accent-foreground"
				class:bg-accent={isActive(link.href)}
				class:text-accent-foreground={isActive(link.href)}
			>
				<Icon class="size-4" />
				{link.label}
			</a>
		{/each}
	</nav>
	<div class="flex flex-col gap-1 border-t p-3">
		<a
			href="/"
			class="flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
		>
			<ArrowLeft class="size-4" />
			{m['admin.back_to_app']({})}
		</a>
		<button
			class="flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium text-destructive transition-colors hover:bg-destructive/10"
			onclick={logout}
		>
			<LogOut class="size-4" />
			{m['nav.logout']({})}
		</button>
	</div>
{/snippet}

<div class="flex min-h-screen flex-1">
	<aside class="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r bg-muted/30 md:flex">
		{@render sidebar()}
	</aside>

	<div class="flex min-w-0 flex-1 flex-col">
		<header class="flex h-16 items-center gap-2 border-b px-4">
			<button
				class="flex size-9 items-center justify-center rounded-md hover:bg-accent md:hidden"
				aria-label={m['nav.open_menu']({})}
				onclick={() => (menuOpen = true)}
			>
				<Menu class="size-5" />
			</button>
			<span class="font-semibold md:hidden">{m['admin.panel']({})}</span>
			<div class="ml-auto flex items-center gap-3">
				<ThemeSwitcher />
				{#if me.data}
					<a href="/user/profile" class="rounded-full" aria-label={m['nav.profile']({})}>
						<UserAvatar profile={me.data} class="size-9 text-sm" />
					</a>
				{/if}
			</div>
		</header>
		<main class="flex-1">
			{@render children()}
		</main>
	</div>
</div>

<Dialog.Root bind:open={menuOpen}>
	<Dialog.Portal>
		<Dialog.Overlay
			class="fixed inset-0 z-50 bg-black/50 data-[state=open]:animate-in data-[state=open]:fade-in-0 md:hidden"
		/>
		<Dialog.Content
			class="fixed inset-y-0 left-0 z-50 flex w-72 max-w-[80vw] flex-col border-r bg-background shadow-xl outline-none data-[state=open]:animate-in data-[state=open]:slide-in-from-left md:hidden"
		>
			<Dialog.Title class="sr-only">{m['admin.panel']({})}</Dialog.Title>
			<Dialog.Close
				class="absolute top-3.5 right-3 flex size-9 items-center justify-center rounded-md hover:bg-accent"
				aria-label={m['nav.close_menu']({})}
			>
				<X class="size-5" />
			</Dialog.Close>
			{@render sidebar()}
		</Dialog.Content>
	</Dialog.Portal>
</Dialog.Root>
