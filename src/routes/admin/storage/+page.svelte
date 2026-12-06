<script lang="ts">
	import PageTitle from '#lib/components/app/page-title.svelte';
	import { Dialog } from 'bits-ui';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { SelectionBarAction } from '#lib/components/app/selection-bar/index.js';
	import type { Column } from '#lib/components/app/data-table/index.js';
	import { UserDirectory, UserIdentity } from '#lib/components/app/user-directory/index.js';
	import { useUserProfile } from '#lib/hooks/use-user-profile.svelte.js';
	import { userService, type ManagedUser } from '#lib/services/user.js';
	import { formatBytes } from '#lib/utils.js';
	import * as m from '#lib/paraglide/messages.js';
	import { HardDrive, Pencil } from '@lucide/svelte';

	const GB = 1024 ** 3;
	const MB = 1024 ** 2;
	const me = useUserProfile();
	const columns: Column<ManagedUser>[] = [
		{ label: m['admin.user']({}), sort: 'email', width: 'minmax(0,1fr)', cell: userCell },
		{ label: m['admin.used']({}), width: '14rem', mobile: 'full', cell: usedCell },
		{ label: m['admin.files']({}), width: '6rem', cell: filesCell },
		{ label: m['admin.share_links']({}), width: '6rem', cell: sharedCell },
		{ label: m['admin.limit']({}), width: '11rem', cell: limitCell }
	];

	let directory = $state<ReturnType<typeof UserDirectory>>();
	let editing = $state<ManagedUser[] | null>(null);
	let mode = $state<'default' | 'custom'>('default');
	let size = $state(2);
	let unit = $state(GB);
	let error = $state('');
	let saving = $state(false);

	function edit(users: ManagedUser[]) {
		const custom = users.length === 1 ? users[0].storage_quota_bytes : null;
		const bytes = custom ?? users[0].storage?.quota_bytes ?? 2 * GB;
		mode = custom == null ? 'default' : 'custom';
		unit = bytes >= GB ? GB : MB;
		size = Math.round((bytes / unit) * 10) / 10;
		error = '';
		editing = users;
	}

	async function save(event: SubmitEvent) {
		event.preventDefault();
		if (!editing) return;
		if (mode === 'custom' && !(size > 0)) {
			error = m['admin.quota_invalid']({});
			return;
		}
		saving = true;
		try {
			const bytes = mode === 'custom' ? Math.round(size * unit) : null;
			if (editing.length === 1) {
				directory?.replace(await userService.setQuota(editing[0].id, bytes));
				directory?.notify(m['admin.updated']({}));
			} else {
				await directory?.runBulk(
					editing,
					(user) => userService.setQuota(user.id, bytes),
					(count) => m['admin.bulk_updated']({ count })
				);
			}
			editing = null;
		} catch (err) {
			error = err instanceof Error ? err.message : String(err);
		} finally {
			saving = false;
		}
	}
</script>

<PageTitle parts={[m['admin.storage_title']({}), m['admin.panel']({})]} />

{#snippet userCell(user: ManagedUser)}
	<UserIdentity {user} self={user.id === me.data?.id} />
{/snippet}

{#snippet usedCell(user: ManagedUser)}
	{@const used = user.storage?.used_bytes ?? 0}
	{@const quota = user.storage?.quota_bytes}
	<div class="space-y-1">
		<p class="whitespace-nowrap">
			{formatBytes(used)}
			{#if quota}<span class="text-muted-foreground">{`/ ${formatBytes(quota)}`}</span>{/if}
		</p>
		{#if quota}
			<div class="h-1.5 overflow-hidden rounded-full bg-muted">
				<div
					class="h-full rounded-full {used / quota > 0.9 ? 'bg-destructive' : 'bg-primary'}"
					style="width: {Math.min(100, (used / quota) * 100)}%"
				></div>
			</div>
		{/if}
	</div>
{/snippet}

{#snippet filesCell(user: ManagedUser)}
	<span class="text-muted-foreground">
		<span class="dt-narrow-only">{`${m['admin.files']({})}: `}</span>{user.storage?.file_count ?? 0}
	</span>
{/snippet}

{#snippet sharedCell(user: ManagedUser)}
	<span class="text-muted-foreground">
		<span class="dt-narrow-only">{`${m['admin.share_links']({})}: `}</span>{user.storage
			?.shared_count ?? 0}
	</span>
{/snippet}

{#snippet limitCell(user: ManagedUser)}
	<div class="flex items-center justify-between gap-2">
		<span
			class="rounded-full px-2 py-0.5 text-xs font-medium {user.storage_quota_bytes == null
				? 'bg-muted text-muted-foreground'
				: 'bg-primary/10 text-primary'}"
		>
			{user.storage_quota_bytes == null
				? m['admin.quota_default']({})
				: m['admin.quota_custom']({})}
		</span>
		<Button variant="outline" size="sm" onclick={() => edit([user])}>
			<Pencil class="size-3.5" />
			{m['admin.edit_quota']({})}
		</Button>
	</div>
{/snippet}

{#snippet bulk(users: ManagedUser[])}
	<SelectionBarAction label={m['admin.edit_quota']({})} icon={Pencil} onclick={() => edit(users)} />
{/snippet}

<UserDirectory
	bind:this={directory}
	title={m['admin.storage_title']({})}
	description={() => m['admin.storage_description']({})}
	icon={HardDrive}
	{columns}
	{bulk}
/>

<Dialog.Root open={editing !== null} onOpenChange={(open) => !open && (editing = null)}>
	<Dialog.Portal>
		<Dialog.Overlay class="fixed inset-0 z-50 bg-black/50" />
		<Dialog.Content
			class="fixed top-1/2 left-1/2 z-50 w-[calc(100vw-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-lg border bg-background p-6 shadow-xl outline-none"
		>
			{#if editing}
				<Dialog.Title class="text-lg font-semibold">{m['admin.quota_title']({})}</Dialog.Title>
				<Dialog.Description class="mt-1 truncate text-sm text-muted-foreground">
					{editing.length === 1
						? editing[0].email
						: m['admin.quota_for_users']({ count: editing.length })}
				</Dialog.Description>
				<form class="mt-4 space-y-4" onsubmit={save}>
					<div class="grid gap-3" role="radiogroup">
						{#each [{ value: 'default', label: m['admin.quota_default']({}), hint: m['admin.quota_default_description']({}) }, { value: 'custom', label: m['admin.quota_custom']({}), hint: m['admin.quota_custom_description']({}) }] as option (option.value)}
							<label
								class="flex gap-3 rounded-lg border p-3 transition-colors has-checked:border-primary has-checked:bg-primary/5"
							>
								<input
									type="radio"
									name="quota"
									class="mt-1 accent-primary"
									value={option.value}
									bind:group={mode}
								/>
								<span>
									<span class="block font-medium">{option.label}</span>
									<span class="text-sm text-muted-foreground">{option.hint}</span>
								</span>
							</label>
						{/each}
					</div>
					{#if mode === 'custom'}
						<div class="flex gap-2">
							<Input
								type="number"
								min="0.1"
								step="0.1"
								class="w-40"
								aria-label={m['admin.quota_size']({})}
								bind:value={size}
							/>
							<select
								class="h-9 rounded-md border bg-background pr-8 pl-3 text-sm"
								aria-label={m['admin.quota_unit']({})}
								bind:value={unit}
							>
								<option value={MB}>MB</option>
								<option value={GB}>GB</option>
							</select>
						</div>
					{/if}
					{#if error}
						<p class="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{error}</p>
					{/if}
					<div class="flex justify-end gap-2">
						<Button type="button" variant="ghost" onclick={() => (editing = null)}>
							{m['admin.cancel']({})}
						</Button>
						<Button type="submit" disabled={saving}>{m['admin.save']({})}</Button>
					</div>
				</form>
			{/if}
		</Dialog.Content>
	</Dialog.Portal>
</Dialog.Root>
