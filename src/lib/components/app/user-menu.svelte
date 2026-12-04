<script lang="ts">
	import { goto } from '$app/navigation';
	import { DropdownMenu } from 'bits-ui';
	import {
		Check,
		ChevronRight,
		LockKeyhole,
		LogOut,
		Monitor,
		Moon,
		Sun,
		SunMoon,
		User
	} from '@lucide/svelte';
	import { MediaQuery } from 'svelte/reactivity';
	import { authService, type UserProfile } from '#lib/services/auth.js';
	import { authStore } from '#lib/stores/auth.svelte.js';
	import { themeStore, type ThemeMode } from '#lib/stores/theme.svelte.js';
	import { useUserProfile } from '#lib/hooks/use-user-profile.svelte.js';
	import { UserAvatar } from '#lib/components/app/user-avatar/index.js';
	import * as m from '#lib/paraglide/messages.js';

	const userProfileQuery = useUserProfile();
	const userProfile = $derived<UserProfile | null>(
		authStore.isAuthenticated && userProfileQuery.data ? userProfileQuery.data : null
	);

	// No room beside the menu on phones, so the Appearance submenu opens below it.
	const narrow = new MediaQuery('max-width: 767px');

	const themeModes: { value: ThemeMode; label: string; icon: typeof Sun }[] = [
		{ value: 'light', label: m['nav.theme_light']({}), icon: Sun },
		{ value: 'dark', label: m['nav.theme_dark']({}), icon: Moon },
		{ value: 'system', label: m['nav.theme_system']({}), icon: Monitor }
	];

	const itemClass =
		'relative flex cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 text-sm transition-colors outline-none select-none hover:bg-accent hover:text-accent-foreground data-disabled:pointer-events-none data-disabled:opacity-50';

	async function handleLogout() {
		await authService.logout();
		authStore.setAuthenticated(false);
		await goto('/auth/login', { invalidateAll: true });
	}

	function getDisplayName(profile: UserProfile | null): string {
		if (!profile) return '';
		const name = `${profile.first_name || ''} ${profile.last_name || ''}`.trim();
		return name || profile.email;
	}
</script>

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
		class="z-50 w-64 max-w-[calc(100vw-2rem)] rounded-md border bg-popover p-0 text-popover-foreground shadow-md outline-none"
		sideOffset={5}
		align="end"
	>
		{#if userProfile}
			<div class="border-b px-4 py-3">
				<div class="flex items-center gap-3">
					<UserAvatar profile={userProfile} class="h-10 w-10 text-sm font-semibold" />
					<div class="flex min-w-0 flex-1 flex-col">
						<p class="truncate text-sm font-medium" title={getDisplayName(userProfile)}>
							{getDisplayName(userProfile)}
						</p>
						{#if getDisplayName(userProfile) !== userProfile.email}
							<p class="truncate text-xs text-muted-foreground" title={userProfile.email}>
								{userProfile.email}
							</p>
						{/if}
					</div>
				</div>
			</div>
		{/if}
		<div class="p-1">
			<DropdownMenu.Item class={itemClass} onclick={() => goto('/user/profile')}>
				<User class="h-4 w-4" />
				{m['nav.profile']({})}
			</DropdownMenu.Item>
			<DropdownMenu.Item class={itemClass} onclick={() => goto('/user/change-password')}>
				<LockKeyhole class="h-4 w-4" />
				{userProfile?.has_password === false
					? m['profile.set_password']({})
					: m['nav.change_password']({})}
			</DropdownMenu.Item>
		</div>
		<div class="border-t p-1">
			<DropdownMenu.Sub>
				<DropdownMenu.SubTrigger
					class="flex cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-none select-none data-highlighted:bg-accent data-highlighted:text-accent-foreground data-[state=open]:bg-accent"
				>
					<SunMoon class="h-4 w-4" />
					<span class="flex-1">{m['nav.theme']({})}</span>
					<ChevronRight class="h-4 w-4 text-muted-foreground" />
				</DropdownMenu.SubTrigger>
				<DropdownMenu.SubContent
					class="z-50 min-w-40 rounded-md border bg-popover p-1 text-popover-foreground shadow-md outline-none"
					side={narrow.current ? 'bottom' : 'left'}
					align={narrow.current ? 'end' : 'start'}
					sideOffset={4}
					collisionPadding={8}
				>
					<DropdownMenu.RadioGroup
						value={themeStore.mode}
						onValueChange={(mode) => themeStore.setMode(mode as ThemeMode)}
					>
						{#each themeModes as mode (mode.value)}
							{@const Icon = mode.icon}
							<DropdownMenu.RadioItem
								value={mode.value}
								closeOnSelect={false}
								class="flex cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-none select-none data-highlighted:bg-accent data-highlighted:text-accent-foreground"
							>
								{#snippet children({ checked })}
									<Icon class="h-4 w-4" />
									<span class="flex-1">{mode.label}</span>
									{#if checked}<Check class="h-4 w-4" />{/if}
								{/snippet}
							</DropdownMenu.RadioItem>
						{/each}
					</DropdownMenu.RadioGroup>
				</DropdownMenu.SubContent>
			</DropdownMenu.Sub>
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
