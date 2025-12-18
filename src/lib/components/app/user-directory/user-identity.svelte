<script lang="ts">
	import { UserAvatar } from '#lib/components/app/user-avatar/index.js';
	import type { UserProfile } from '#lib/services/auth.js';
	import type { ManagedUser } from '#lib/services/user.js';
	import * as m from '#lib/paraglide/messages.js';

	let { user, self = false }: { user: ManagedUser; self?: boolean } = $props();

	const name = $derived([user.first_name, user.last_name].filter(Boolean).join(' '));
</script>

<div class="flex min-w-0 items-center gap-3">
	<UserAvatar profile={user as UserProfile} class="size-9 shrink-0 text-sm" />
	<div class="min-w-0">
		<p class="truncate font-medium">
			{name || user.email}
			{#if self}
				<span class="text-xs font-normal text-muted-foreground">({m['admin.you']({})})</span>
			{/if}
		</p>
		{#if name}
			<p class="truncate text-sm text-muted-foreground">{user.email}</p>
		{/if}
	</div>
</div>
