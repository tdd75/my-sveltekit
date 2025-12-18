<script lang="ts">
	import { page } from '$app/state';
	import { afterNavigate } from '$app/navigation';
	import { Dialog } from 'bits-ui';
	import {
		ArrowLeft,
		HardDrive,
		LayoutDashboard,
		Menu,
		ShieldCheck,
		Users,
		X
	} from '@lucide/svelte';
	import LanguageSwitcher from '#lib/components/app/language-switcher.svelte';
	import UserMenu from '#lib/components/app/user-menu.svelte';
	import * as m from '#lib/paraglide/messages.js';

	let { children } = $props();

	const links = [
		{ href: '/admin', label: m['admin.overview']({}), icon: LayoutDashboard },
		{ href: '/admin/users', label: m['admin.users_title']({}), icon: Users },
		{ href: '/admin/roles', label: m['admin.roles_title']({}), icon: ShieldCheck },
		{ href: '/admin/storage', label: m['admin.storage_title']({}), icon: HardDrive }
	];

	let menuOpen = $state(false);
	afterNavigate(() => (menuOpen = false));

	function isActive(href: string) {
		const path = page.url.pathname.replace(/\/$/, '');
		return href === '/admin' ? path === '/admin' : path.startsWith(href);
	}
</script>

{#snippet sidebar()}
	<div class="flex h-14 shrink-0 items-center gap-2.5 px-4 font-semibold">
		<span class="flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
			<ShieldCheck class="size-4" />
		</span>
		{m['admin.panel']({})}
	</div>
	<nav class="flex flex-1 flex-col gap-1 px-2 py-2">
		{#each links as link (link.href)}
			{@const Icon = link.icon}
			{@const active = isActive(link.href)}
			<a
				href={link.href}
				aria-current={active ? 'page' : undefined}
				class={[
					'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-all duration-200',
					active
						? 'bg-background text-foreground shadow-sm ring-1 ring-border/60'
						: 'text-muted-foreground hover:bg-background/70 hover:text-foreground'
				]}
			>
				<Icon class={['size-4 transition-colors', active && 'text-primary']} />
				{link.label}
			</a>
		{/each}
	</nav>
	<div class="p-2">
		<a
			href="/"
			class="flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground transition-all duration-200 hover:bg-background/70 hover:text-foreground"
		>
			<ArrowLeft class="size-4" />
			{m['admin.back_to_app']({})}
		</a>
	</div>
{/snippet}

<div class="flex min-h-screen flex-1">
	<aside class="sticky top-0 hidden h-screen w-64 shrink-0 p-3 md:flex">
		<div class="flex flex-1 flex-col rounded-2xl border bg-muted/40 shadow-sm">
			{@render sidebar()}
		</div>
	</aside>

	<div class="flex min-w-0 flex-1 flex-col">
		<header class="flex h-16 items-center gap-2 border-b px-4">
			<button
				class="flex size-9 items-center justify-center rounded-lg hover:bg-accent md:hidden"
				aria-label={m['nav.open_menu']({})}
				onclick={() => (menuOpen = true)}
			>
				<Menu class="size-5" />
			</button>
			<span class="font-semibold md:hidden">{m['admin.panel']({})}</span>
			<div class="ml-auto flex items-center gap-2 md:gap-4">
				<LanguageSwitcher />
				<UserMenu />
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
			class="fixed inset-y-2 left-2 z-50 flex w-72 max-w-[80vw] flex-col rounded-2xl border bg-muted p-1 shadow-xl outline-none data-[state=open]:animate-in data-[state=open]:slide-in-from-left md:hidden"
		>
			<Dialog.Title class="sr-only">{m['admin.panel']({})}</Dialog.Title>
			<Dialog.Close
				class="absolute top-3 right-3 flex size-9 items-center justify-center rounded-lg hover:bg-background/70"
				aria-label={m['nav.close_menu']({})}
			>
				<X class="size-5" />
			</Dialog.Close>
			{@render sidebar()}
		</Dialog.Content>
	</Dialog.Portal>
</Dialog.Root>
