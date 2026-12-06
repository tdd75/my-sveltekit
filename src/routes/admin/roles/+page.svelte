<script lang="ts">
	import PageTitle from '#lib/components/app/page-title.svelte';
	import { SelectionBarAction } from '#lib/components/app/selection-bar/index.js';
	import type { Column } from '#lib/components/app/data-table/index.js';
	import { UserDirectory, UserIdentity } from '#lib/components/app/user-directory/index.js';
	import { useUserProfile } from '#lib/hooks/use-user-profile.svelte.js';
	import { isAdmin } from '#lib/services/auth.js';
	import { userService, type ManagedUser, type Role } from '#lib/services/user.js';
	import * as m from '#lib/paraglide/messages.js';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import { ShieldCheck, UserRound } from '@lucide/svelte';

	const me = useUserProfile();
	const columns: Column<ManagedUser>[] = [
		{ label: m['admin.user']({}), sort: 'email', width: 'minmax(0,1fr)', cell: userCell },
		{
			label: m['admin.created_at']({}),
			sort: 'id',
			descFirst: true,
			width: '8rem',
			mobile: 'hidden',
			cell: createdCell
		},
		{ label: m['admin.role']({}), width: '12rem', mobile: 'end', cell: roleCell }
	];

	let directory = $state<ReturnType<typeof UserDirectory>>();
	let saving = $state<number | null>(null);

	const isSelf = (user: ManagedUser) => user.id === me.data?.id;

	async function setRole(user: ManagedUser, select: HTMLSelectElement) {
		saving = user.id;
		const role = select.value as Role;
		try {
			directory?.replace(await userService.setRole(user.id, role));
			directory?.notify(m['admin.updated']({}));
		} catch (err) {
			directory?.fail(err);
			select.value = isAdmin(user) ? 'admin' : 'user';
		} finally {
			saving = null;
		}
	}
</script>

<PageTitle parts={[m['admin.roles_title']({}), m['admin.panel']({})]} />

{#snippet userCell(user: ManagedUser)}
	<UserIdentity {user} self={isSelf(user)} />
{/snippet}

{#snippet roleCell(user: ManagedUser)}
	<select
		class="h-9 w-full rounded-md border bg-background pr-8 pl-3 text-sm disabled:opacity-60"
		aria-label={m['admin.role']({})}
		title={isSelf(user) ? m['admin.cannot_change_own_role']({}) : undefined}
		disabled={isSelf(user) || saving === user.id}
		value={isAdmin(user) ? 'admin' : 'user'}
		onchange={(event) => setRole(user, event.currentTarget)}
	>
		<option value="user">{m['admin.role_user']({})}</option>
		<option value="admin">{m['admin.role_admin']({})}</option>
	</select>
{/snippet}

{#snippet createdCell(user: ManagedUser)}
	<span class="text-muted-foreground">
		{user.created_at ? new Date(user.created_at).toLocaleDateString(getLocale()) : ''}
	</span>
{/snippet}

{#snippet bulk(users: ManagedUser[])}
	{@const others = users.filter((user) => !isSelf(user))}
	{@const admins = others.filter((user) => isAdmin(user))}
	{@const members = others.filter((user) => !isAdmin(user))}
	<SelectionBarAction
		label={m['admin.make_admin']({})}
		icon={ShieldCheck}
		hidden={members.length === 0}
		onclick={() =>
			directory?.runBulk(
				members,
				(user) => userService.setRole(user.id, 'admin'),
				(count) => m['admin.bulk_updated']({ count })
			)}
	/>
	<SelectionBarAction
		label={m['admin.make_user']({})}
		icon={UserRound}
		hidden={admins.length === 0}
		onclick={() =>
			directory?.runBulk(
				admins,
				(user) => userService.setRole(user.id, 'user'),
				(count) => m['admin.bulk_updated']({ count })
			)}
	/>
{/snippet}

{#snippet actions()}
	<div class="hidden w-full gap-2 text-sm sm:grid sm:w-auto sm:grid-cols-2">
		<p class="flex items-start gap-2 rounded-md border p-3">
			<ShieldCheck class="mt-0.5 size-4 shrink-0 text-primary" />
			<span>
				<span class="block font-medium">{m['admin.role_admin']({})}</span>
				<span class="text-muted-foreground">{m['admin.role_admin_description']({})}</span>
			</span>
		</p>
		<p class="flex items-start gap-2 rounded-md border p-3">
			<UserRound class="mt-0.5 size-4 shrink-0 text-muted-foreground" />
			<span>
				<span class="block font-medium">{m['admin.role_user']({})}</span>
				<span class="text-muted-foreground">{m['admin.role_user_description']({})}</span>
			</span>
		</p>
	</div>
{/snippet}

<UserDirectory
	bind:this={directory}
	title={m['admin.roles_title']({})}
	description={() => m['admin.roles_description']({})}
	icon={ShieldCheck}
	{columns}
	{actions}
	{bulk}
	roleFilter
/>
