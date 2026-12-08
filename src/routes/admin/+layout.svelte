<script lang="ts">
	import { page } from '$app/state';
	import { onMount } from 'svelte';
	import { afterNavigate } from '$app/navigation';
	import { Dialog } from 'bits-ui';
	import {
		ArrowLeft,
		HardDrive,
		LayoutDashboard,
		Menu,
		PanelLeftClose,
		PanelLeftOpen,
		ShieldCheck,
		SlidersHorizontal,
		Users,
		X
	} from '@lucide/svelte';
	import LanguageSwitcher from '#lib/components/app/language-switcher.svelte';
	import UserMenu from '#lib/components/app/user-menu.svelte';
	import * as m from '#lib/paraglide/messages.js';

	let { children } = $props();

	const links = [
		{ href: '/admin', label: m['admin.overview']({}), icon: LayoutDashboard },
		{ href: '/admin/config', label: m['admin.config_title']({}), icon: SlidersHorizontal },
		{ href: '/admin/users', label: m['admin.users_title']({}), icon: Users },
		{ href: '/admin/roles', label: m['admin.roles_title']({}), icon: ShieldCheck },
		{ href: '/admin/storage', label: m['admin.storage_title']({}), icon: HardDrive }
	];

	let menuOpen = $state(false);
	let collapsed = $state(false);
	onMount(() => (collapsed = localStorage.getItem('admin-sidebar') === 'collapsed'));
	afterNavigate(() => (menuOpen = false));

	function toggleCollapsed() {
		collapsed = !collapsed;
		localStorage.setItem('admin-sidebar', collapsed ? 'collapsed' : 'expanded');
	}

	function isActive(href: string) {
		const path = page.url.pathname.replace(/\/$/, '');
		return href === '/admin' ? path === '/admin' : path.startsWith(href);
	}
</script>

{#snippet sidebar(compact: boolean, collapsible: boolean)}
	{@const label = ['whitespace-nowrap transition-opacity duration-200', compact && 'opacity-0']}
	{@const item =
		'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-all duration-200'}
	{@const idle = 'text-muted-foreground hover:bg-background/70 hover:text-foreground'}
	<div class="flex h-14 shrink-0 items-center gap-2.5 px-3 font-semibold">
		{#if !compact}
			<span
				class="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"
			>
				<ShieldCheck class="size-4" />
			</span>
			<span class="truncate">{m['admin.panel']({})}</span>
		{/if}
		{#if collapsible}
			{@const toggleLabel = compact
				? m['admin.expand_sidebar']({})
				: m['admin.collapse_sidebar']({})}
			<button
				type="button"
				title={toggleLabel}
				aria-label={toggleLabel}
				aria-expanded={!compact}
				class="ml-auto flex size-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-background/70 hover:text-foreground"
				onclick={toggleCollapsed}
			>
				{#if compact}
					<PanelLeftOpen class="size-4" />
				{:else}
					<PanelLeftClose class="size-4" />
				{/if}
			</button>
		{/if}
	</div>
	<nav class="flex flex-1 flex-col gap-1 px-2 py-2">
		{#each links as link (link.href)}
			{@const Icon = link.icon}
			{@const active = isActive(link.href)}
			<a
				href={link.href}
				title={compact ? link.label : undefined}
				aria-current={active ? 'page' : undefined}
				class={[
					item,
					active ? 'bg-background text-foreground shadow-sm ring-1 ring-border/60' : idle
				]}
			>
				<Icon class={['size-4 shrink-0 transition-colors', active && 'text-primary']} />
				<span class={label}>{link.label}</span>
			</a>
		{/each}
	</nav>
	<div class="p-2">
		<a href="/" title={compact ? m['admin.back_to_app']({}) : undefined} class={[item, idle]}>
			<ArrowLeft class="size-4 shrink-0" />
			<span class={label}>{m['admin.back_to_app']({})}</span>
		</a>
	</div>
{/snippet}

<div class="flex min-h-screen flex-1">
	<aside
		class={[
			'sticky top-0 hidden h-screen shrink-0 p-3 transition-[width] duration-200 md:flex',
			collapsed ? 'w-20' : 'w-64'
		]}
	>
		<div
			class="flex min-w-0 flex-1 flex-col overflow-hidden rounded-2xl border bg-muted/40 shadow-sm"
		>
			{@render sidebar(collapsed, true)}
		</div>
	</aside>

	<div class="flex min-w-0 flex-1 flex-col">
		<header class="flex h-16 items-center gap-2 border-b px-5 sm:px-6">
			<button
				class="-ml-2 flex size-9 items-center justify-center rounded-lg hover:bg-accent md:hidden"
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
			{@render sidebar(false, false)}
		</Dialog.Content>
	</Dialog.Portal>
</Dialog.Root>
