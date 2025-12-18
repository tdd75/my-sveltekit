<script lang="ts">
	import { onMount } from 'svelte';
	import { Dialog } from 'bits-ui';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Card, CardContent } from '#lib/components/ui/card/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { Label } from '#lib/components/ui/label/index.js';
	import { PhoneInput } from '#lib/components/app/phone-input/index.js';
	import { UserAvatar } from '#lib/components/app/user-avatar/index.js';
	import { useUserProfile } from '#lib/hooks/use-user-profile.svelte.js';
	import { isAdmin, type UserProfile } from '#lib/services/auth.js';
	import { userService, type ManagedUser, type Role } from '#lib/services/user.js';
	import { isValidPhone } from '#lib/phone.js';
	import { formatBytes } from '#lib/utils.js';
	import * as m from '#lib/paraglide/messages.js';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import {
		ArrowUpDown,
		ChevronLeft,
		ChevronRight,
		Pencil,
		Plus,
		Search,
		ShieldCheck,
		Trash2,
		Users,
		X
	} from '@lucide/svelte';

	const pageSizes = [10, 20, 50];
	const me = useUserProfile();

	let users = $state<ManagedUser[]>([]);
	let count = $state(0);
	let page = $state(1);
	let pageSize = $state(10);
	let email = $state('');
	let role = $state<Role | ''>('');
	const sorts = [
		{ value: '-id', label: m['admin.sort_newest']({}) },
		{ value: 'id', label: m['admin.sort_oldest']({}) },
		{ value: 'email', label: m['admin.sort_email_asc']({}) },
		{ value: '-email', label: m['admin.sort_email_desc']({}) },
		{ value: 'first_name', label: m['admin.sort_name_asc']({}) }
	];
	let orderBy = $state('-id');
	let loading = $state(true);
	let error = $state('');
	let notice = $state('');
	let noticeTimer: ReturnType<typeof setTimeout> | undefined;

	const totalPages = $derived(Math.max(1, Math.ceil(count / pageSize)));

	// Create or edit form; `id` is undefined when creating.
	interface Form {
		id?: number;
		email: string;
		password: string;
		first_name: string;
		last_name: string;
		phone: string;
		role: Role;
	}
	let form = $state<Form | null>(null);
	let formError = $state('');
	let saving = $state(false);
	let deleting = $state<ManagedUser | null>(null);

	const isSelf = (user: { id?: number }) => user.id !== undefined && user.id === me.data?.id;

	function message(err: unknown) {
		return err instanceof Error ? err.message : String(err);
	}

	function showNotice(text: string) {
		notice = text;
		clearTimeout(noticeTimer);
		noticeTimer = setTimeout(() => (notice = ''), 3000);
	}

	let loadId = 0;

	async function load() {
		const id = ++loadId;
		loading = true;
		error = '';
		try {
			const list = await userService.list({ page, pageSize, email: email.trim(), role, orderBy });
			if (id !== loadId) return;
			if (list.items.length === 0 && page > 1) {
				page = Math.max(1, Math.ceil(list.count / pageSize));
				return load();
			}
			users = list.items;
			count = list.count;
		} catch (err) {
			if (id === loadId) error = message(err);
		} finally {
			if (id === loadId) loading = false;
		}
	}

	function goTo(next: number) {
		page = Math.min(Math.max(1, next), totalPages);
		load();
	}

	let searchTimer: ReturnType<typeof setTimeout> | undefined;
	function onSearch() {
		clearTimeout(searchTimer);
		searchTimer = setTimeout(() => goTo(1), 300);
	}

	function displayName(user: ManagedUser) {
		return [user.first_name, user.last_name].filter(Boolean).join(' ');
	}

	function formatDate(value?: string | null) {
		return value ? new Date(value).toLocaleDateString(getLocale()) : '';
	}

	function openCreate() {
		formError = '';
		form = {
			email: '',
			password: '',
			first_name: '',
			last_name: '',
			phone: '',
			role: 'user'
		};
	}

	function openEdit(user: ManagedUser) {
		formError = '';
		form = {
			id: user.id,
			email: user.email,
			password: '',
			first_name: user.first_name ?? '',
			last_name: user.last_name ?? '',
			phone: user.phone ?? '',
			role: isAdmin(user) ? 'admin' : 'user'
		};
	}

	async function save(event: SubmitEvent) {
		event.preventDefault();
		if (!form) return;
		if (!isValidPhone(form.phone)) {
			formError = m['admin.phone_invalid']({});
			return;
		}
		saving = true;
		formError = '';
		const input = {
			email: form.email.trim(),
			first_name: form.first_name.trim() || null,
			last_name: form.last_name.trim() || null,
			phone: form.phone || null,
			...(isSelf(form) ? {} : { role: form.role }),
			...(form.password ? { password: form.password } : {})
		};
		try {
			if (form.id === undefined) {
				await userService.create(input);
				showNotice(m['admin.created']({}));
				page = 1;
			} else {
				await userService.update(form.id, input);
				showNotice(m['admin.updated']({}));
			}
			form = null;
			await load();
		} catch (err) {
			formError = message(err);
		} finally {
			saving = false;
		}
	}

	async function confirmDelete() {
		if (!deleting) return;
		saving = true;
		try {
			await userService.remove(deleting.id);
			deleting = null;
			showNotice(m['admin.deleted']({}));
			await load();
		} catch (err) {
			error = message(err);
			deleting = null;
		} finally {
			saving = false;
		}
	}

	onMount(() => {
		load();
		return () => {
			clearTimeout(noticeTimer);
			clearTimeout(searchTimer);
		};
	});
</script>

{#snippet roleBadge(user: ManagedUser)}
	{#if isAdmin(user)}
		<span
			class="inline-flex items-center gap-1 rounded-full bg-primary px-2 py-0.5 text-xs font-medium text-primary-foreground"
		>
			<ShieldCheck class="size-3" />
			{m['admin.role_admin']({})}
		</span>
	{:else}
		<span class="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
			{m['admin.role_user']({})}
		</span>
		{#if !user.email_verified}
			<span
				class="rounded-full bg-amber-500/15 px-2 py-0.5 text-xs font-medium text-amber-600 dark:text-amber-400"
			>
				{m['admin.unverified']({})}
			</span>
		{/if}
	{/if}
{/snippet}

{#snippet storage(user: ManagedUser)}
	{@const used = user.storage?.used_bytes ?? 0}
	{@const quota = user.storage?.quota_bytes}
	<div class="min-w-32 space-y-1">
		<p class="text-sm whitespace-nowrap">
			{formatBytes(used)}
			{#if quota}
				<span class="text-muted-foreground">{`/ ${formatBytes(quota)}`}</span>
			{/if}
		</p>
		{#if quota}
			<div class="h-1.5 overflow-hidden rounded-full bg-muted">
				<div
					class="h-full rounded-full {used / quota > 0.9 ? 'bg-destructive' : 'bg-primary'}"
					style="width: {Math.min(100, (used / quota) * 100)}%"
				></div>
			</div>
		{/if}
		<p class="text-xs text-muted-foreground">
			{m['admin.file_count']({ count: user.storage?.file_count ?? 0 })}
		</p>
	</div>
{/snippet}

{#snippet actions(user: ManagedUser)}
	<div class="flex shrink-0 gap-1">
		<Button
			variant="ghost"
			size="icon"
			aria-label={m['admin.edit']({})}
			title={m['admin.edit']({})}
			onclick={() => openEdit(user)}
		>
			<Pencil class="size-4" />
		</Button>
		<Button
			variant="ghost"
			size="icon"
			class="text-destructive hover:bg-destructive/10 hover:text-destructive"
			aria-label={m['admin.delete']({})}
			title={isSelf(user) ? m['admin.cannot_delete_self']({}) : m['admin.delete']({})}
			disabled={isSelf(user)}
			onclick={() => (deleting = user)}
		>
			<Trash2 class="size-4" />
		</Button>
	</div>
{/snippet}

<div class="mx-auto max-w-6xl px-4 py-8">
	<div class="mb-6 flex flex-wrap items-end justify-between gap-4">
		<div>
			<h1 class="flex items-center gap-2 text-3xl font-bold">
				<Users class="size-7" />
				{m['admin.users_title']({})}
			</h1>
			<p class="mt-2 text-muted-foreground">{m['admin.users_description']({ count })}</p>
		</div>
		<Button onclick={openCreate}>
			<Plus class="size-4" />
			{m['admin.add_user']({})}
		</Button>
	</div>

	<div class="mb-4 flex flex-wrap gap-2">
		<label class="relative min-w-0 flex-1 basis-60">
			<Search
				class="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
			/>
			<Input
				type="search"
				class="pl-9"
				placeholder={m['admin.search_email']({})}
				aria-label={m['admin.search_email']({})}
				bind:value={email}
				oninput={onSearch}
			/>
		</label>
		<select
			class="h-9 rounded-md border bg-background px-2 text-sm"
			aria-label={m['admin.role']({})}
			bind:value={role}
			onchange={() => goTo(1)}
		>
			<option value="">{m['admin.all_roles']({})}</option>
			<option value="admin">{m['admin.role_admin']({})}</option>
			<option value="user">{m['admin.role_user']({})}</option>
		</select>
		<label class="relative">
			<ArrowUpDown
				class="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
			/>
			<select
				class="h-9 rounded-md border bg-background pr-2 pl-8 text-sm"
				aria-label={m['admin.sort']({})}
				bind:value={orderBy}
				onchange={() => goTo(1)}
			>
				{#each sorts as sort (sort.value)}
					<option value={sort.value}>{sort.label}</option>
				{/each}
			</select>
		</label>
	</div>

	{#if error}
		<p class="mb-4 rounded-md bg-destructive/10 p-3 text-sm text-destructive">{error}</p>
	{/if}

	<Card>
		<CardContent class="px-0">
			{#if loading}
				<div class="animate-pulse divide-y" aria-busy="true" aria-label={m['admin.loading']({})}>
					{#each { length: Math.min(pageSize, 6) }, index (index)}
						<div class="flex items-center gap-3 px-4 py-3">
							<div class="size-10 shrink-0 rounded-full bg-muted"></div>
							<div class="flex-1 space-y-2">
								<div class="h-4 w-1/3 rounded bg-muted"></div>
								<div class="h-3 w-1/2 rounded bg-muted"></div>
							</div>
						</div>
					{/each}
				</div>
			{:else if users.length === 0}
				<p class="py-10 text-center text-muted-foreground">{m['admin.empty']({})}</p>
			{:else}
				<table class="hidden w-full text-sm md:table">
					<thead class="border-b text-left text-muted-foreground">
						<tr>
							<th class="px-4 py-2 font-medium">{m['admin.user']({})}</th>
							<th class="px-4 py-2 font-medium">{m['admin.phone']({})}</th>
							<th class="px-4 py-2 font-medium">{m['admin.role']({})}</th>
							<th class="px-4 py-2 font-medium">{m['admin.storage']({})}</th>
							<th class="px-4 py-2 font-medium">{m['admin.created_at']({})}</th>
							<th class="px-4 py-2"><span class="sr-only">{m['admin.actions']({})}</span></th>
						</tr>
					</thead>
					<tbody class="divide-y">
						{#each users as user (user.id)}
							<tr>
								<td class="px-4 py-3">
									<div class="flex items-center gap-3">
										<UserAvatar profile={user as UserProfile} class="size-9 text-sm" />
										<div class="min-w-0">
											<p class="truncate font-medium">
												{displayName(user) || user.email}
												{#if isSelf(user)}
													<span class="text-xs font-normal text-muted-foreground">
														({m['admin.you']({})})
													</span>
												{/if}
											</p>
											{#if displayName(user)}
												<p class="truncate text-muted-foreground">{user.email}</p>
											{/if}
										</div>
									</div>
								</td>
								<td class="px-4 py-3 whitespace-nowrap">{user.phone ?? '—'}</td>
								<td class="px-4 py-3">
									<div class="flex flex-wrap gap-1">{@render roleBadge(user)}</div>
								</td>
								<td class="px-4 py-3">{@render storage(user)}</td>
								<td class="px-4 py-3 whitespace-nowrap text-muted-foreground">
									{formatDate(user.created_at)}
								</td>
								<td class="px-4 py-3">{@render actions(user)}</td>
							</tr>
						{/each}
					</tbody>
				</table>
				<ul class="divide-y md:hidden">
					{#each users as user (user.id)}
						<li class="flex items-center gap-3 px-4 py-3">
							<UserAvatar profile={user as UserProfile} class="size-10 text-sm" />
							<div class="min-w-0 flex-1 space-y-1">
								<p class="truncate font-medium">{displayName(user) || user.email}</p>
								{#if displayName(user)}
									<p class="truncate text-sm text-muted-foreground">{user.email}</p>
								{/if}
								<div class="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
									{@render roleBadge(user)}
									{#if user.phone}<span>{user.phone}</span>{/if}
								</div>
								<div class="max-w-48 pt-1">{@render storage(user)}</div>
							</div>
							{@render actions(user)}
						</li>
					{/each}
				</ul>
			{/if}
		</CardContent>
	</Card>

	{#if count > 0}
		<div class="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm">
			<label class="flex items-center gap-2 text-muted-foreground">
				{m['files.per_page']({})}
				<select
					class="h-9 rounded-md border bg-background px-2 text-foreground"
					bind:value={pageSize}
					onchange={() => goTo(1)}
				>
					{#each pageSizes as size (size)}
						<option value={size}>{size}</option>
					{/each}
				</select>
			</label>
			<div class="flex items-center gap-2">
				<span class="text-muted-foreground">
					{m['files.page_info']({
						from: (page - 1) * pageSize + 1,
						to: Math.min(page * pageSize, count),
						count
					})}
				</span>
				<Button
					variant="outline"
					size="icon"
					aria-label={m['files.previous_page']({})}
					disabled={page <= 1 || loading}
					onclick={() => goTo(page - 1)}
				>
					<ChevronLeft class="size-4" />
				</Button>
				<span class="min-w-12 text-center">{page} / {totalPages}</span>
				<Button
					variant="outline"
					size="icon"
					aria-label={m['files.next_page']({})}
					disabled={page >= totalPages || loading}
					onclick={() => goTo(page + 1)}
				>
					<ChevronRight class="size-4" />
				</Button>
			</div>
		</div>
	{/if}
</div>

<Dialog.Root open={form !== null} onOpenChange={(open) => !open && (form = null)}>
	<Dialog.Portal>
		<Dialog.Overlay class="fixed inset-0 z-50 bg-black/50" />
		<Dialog.Content
			class="fixed top-1/2 left-1/2 z-50 max-h-[calc(100vh-2rem)] w-[calc(100vw-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-lg border bg-background p-6 shadow-xl outline-none"
		>
			{#if form}
				<div class="mb-4 flex items-center justify-between">
					<Dialog.Title class="text-lg font-semibold">
						{form.id === undefined ? m['admin.add_user']({}) : m['admin.edit_user']({})}
					</Dialog.Title>
					<Dialog.Close
						class="flex size-8 items-center justify-center rounded-md hover:bg-accent"
						aria-label={m['files.close']({})}
					>
						<X class="size-4" />
					</Dialog.Close>
				</div>
				<form class="space-y-4" onsubmit={save}>
					<div class="space-y-2">
						<Label for="user-email">Email</Label>
						<Input
							id="user-email"
							type="email"
							autocomplete="off"
							required
							bind:value={form.email}
						/>
					</div>
					<div class="space-y-2">
						<Label for="user-password">{m['admin.password']({})}</Label>
						<Input
							id="user-password"
							type="password"
							autocomplete="new-password"
							required={form.id === undefined}
							placeholder={form.id === undefined ? '' : m['admin.password_keep']({})}
							bind:value={form.password}
						/>
					</div>
					<div class="grid gap-4 sm:grid-cols-2">
						<div class="space-y-2">
							<Label for="user-first">{m['profile.first_name_label']({})}</Label>
							<Input id="user-first" bind:value={form.first_name} />
						</div>
						<div class="space-y-2">
							<Label for="user-last">{m['profile.last_name_label']({})}</Label>
							<Input id="user-last" bind:value={form.last_name} />
						</div>
					</div>
					<div class="space-y-2">
						<Label for="user-phone">{m['admin.phone']({})}</Label>
						<PhoneInput id="user-phone" bind:value={form.phone} />
					</div>
					<div class="space-y-2">
						<Label for="user-role">{m['admin.role']({})}</Label>
						<select
							id="user-role"
							class="h-9 w-full rounded-md border bg-background px-2 text-sm disabled:opacity-50"
							bind:value={form.role}
							disabled={isSelf(form)}
						>
							<option value="user">{m['admin.role_user']({})}</option>
							<option value="admin">{m['admin.role_admin']({})}</option>
						</select>
						{#if isSelf(form)}
							<p class="text-xs text-muted-foreground">{m['admin.cannot_change_own_role']({})}</p>
						{/if}
					</div>
					{#if formError}
						<p class="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{formError}</p>
					{/if}
					<div class="flex justify-end gap-2 pt-2">
						<Button type="button" variant="ghost" onclick={() => (form = null)}>
							{m['admin.cancel']({})}
						</Button>
						<Button type="submit" disabled={saving}>{m['admin.save']({})}</Button>
					</div>
				</form>
			{/if}
		</Dialog.Content>
	</Dialog.Portal>
</Dialog.Root>

<Dialog.Root open={deleting !== null} onOpenChange={(open) => !open && (deleting = null)}>
	<Dialog.Portal>
		<Dialog.Overlay class="fixed inset-0 z-50 bg-black/50" />
		<Dialog.Content
			class="fixed top-1/2 left-1/2 z-50 w-[calc(100vw-2rem)] max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-lg border bg-background p-6 shadow-xl outline-none"
		>
			{#if deleting}
				<Dialog.Title class="text-lg font-semibold">{m['admin.delete_title']({})}</Dialog.Title>
				<Dialog.Description class="mt-2 text-sm text-muted-foreground">
					{m['admin.delete_description']({ email: deleting.email })}
				</Dialog.Description>
				<div class="mt-6 flex justify-end gap-2">
					<Button variant="ghost" onclick={() => (deleting = null)}>{m['admin.cancel']({})}</Button>
					<Button variant="destructive" disabled={saving} onclick={confirmDelete}>
						{m['admin.delete']({})}
					</Button>
				</div>
			{/if}
		</Dialog.Content>
	</Dialog.Portal>
</Dialog.Root>

{#if notice}
	<div
		class="fixed bottom-6 left-1/2 z-[60] max-w-[calc(100vw-2rem)] -translate-x-1/2 rounded-full bg-foreground px-4 py-2 text-sm text-background shadow-lg"
		role="status"
	>
		{notice}
	</div>
{/if}
