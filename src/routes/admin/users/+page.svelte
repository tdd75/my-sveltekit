<script lang="ts">
	import PageTitle from '#lib/components/app/page-title.svelte';
	import type { Snippet } from 'svelte';
	import { Dialog } from 'bits-ui';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { Label } from '#lib/components/ui/label/index.js';
	import {
		ContextMenu,
		type MenuEntry,
		type MenuState
	} from '#lib/components/app/context-menu/index.js';
	import { PasswordInput } from '#lib/components/app/password-input/index.js';
	import { PhoneInput } from '#lib/components/app/phone-input/index.js';
	import { SelectionBarAction } from '#lib/components/app/selection-bar/index.js';
	import SortHeader from '#lib/components/app/sort-header.svelte';
	import {
		UserDirectory,
		UserIdentity,
		type Sort
	} from '#lib/components/app/user-directory/index.js';
	import { useUserProfile } from '#lib/hooks/use-user-profile.svelte.js';
	import { userService, type ManagedUser, type Role } from '#lib/services/user.js';
	import { isValidPhone } from '#lib/phone.js';
	import * as m from '#lib/paraglide/messages.js';
	import {
		BadgeCheck,
		KeyRound,
		Lock,
		LockOpen,
		LogOut,
		MoreVertical,
		Pencil,
		Plus,
		Trash2,
		Users,
		X
	} from '@lucide/svelte';

	const me = useUserProfile();
	const columns = 'minmax(0,1fr) 9rem 11rem 10rem 2.5rem';

	let directory = $state<ReturnType<typeof UserDirectory>>();
	let menu = $state<MenuState | null>(null);
	let saving = $state(false);
	let formError = $state('');

	interface Info {
		email: string;
		first_name: string;
		last_name: string;
		phone: string;
	}
	let creating = $state<(Info & { password: string; role: Role }) | null>(null);
	let editing = $state<(Info & { id: number }) | null>(null);
	let passwordFor = $state<ManagedUser | null>(null);
	let password = $state('');
	let deleting = $state<ManagedUser[] | null>(null);

	const isSelf = (user: ManagedUser) => user.id === me.data?.id;

	function info(form: Info) {
		return {
			email: form.email.trim(),
			first_name: form.first_name.trim() || null,
			last_name: form.last_name.trim() || null,
			phone: form.phone || null
		};
	}

	/** Runs an action from the menu and reports how it went. */
	async function act(action: () => Promise<ManagedUser | void>, done: string) {
		try {
			const user = await action();
			if (user) directory?.replace(user);
			directory?.notify(done);
		} catch (err) {
			directory?.fail(err);
		}
	}

	function actionsFor(user: ManagedUser): MenuEntry[] {
		const self = isSelf(user);
		return [
			{
				label: m['admin.edit_info']({}),
				icon: Pencil,
				onSelect: () => {
					formError = '';
					editing = {
						id: user.id,
						email: user.email,
						first_name: user.first_name ?? '',
						last_name: user.last_name ?? '',
						phone: user.phone ?? ''
					};
				}
			},
			{
				label: m['admin.set_password']({}),
				icon: KeyRound,
				onSelect: () => {
					formError = '';
					password = '';
					passwordFor = user;
				}
			},
			{
				label: user.email_verified ? m['admin.mark_unverified']({}) : m['admin.mark_verified']({}),
				icon: BadgeCheck,
				onSelect: () =>
					act(
						() => userService.setEmailVerified(user.id, !user.email_verified),
						m['admin.updated']({})
					)
			},
			'separator',
			user.active === false
				? {
						label: m['admin.unlock']({}),
						icon: LockOpen,
						onSelect: () =>
							act(() => userService.setActive(user.id, true), m['admin.unlocked_done']({}))
					}
				: {
						label: m['admin.lock']({}),
						icon: Lock,
						disabled: self,
						onSelect: () =>
							act(() => userService.setActive(user.id, false), m['admin.locked_done']({}))
					},
			{
				label: m['admin.revoke_sessions']({}),
				icon: LogOut,
				onSelect: () =>
					act(() => userService.revokeSessions(user.id), m['admin.sessions_revoked']({}))
			},
			'separator',
			{
				label: m['admin.delete']({}),
				icon: Trash2,
				danger: true,
				disabled: self,
				onSelect: () => (deleting = [user])
			}
		];
	}

	function openMenu(event: MouseEvent, user: ManagedUser) {
		event.preventDefault();
		if (event.type === 'contextmenu') {
			menu = { x: event.clientX, y: event.clientY, entries: actionsFor(user) };
		} else {
			const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
			menu = { x: rect.right - 208, y: rect.bottom + 4, entries: actionsFor(user) };
		}
	}

	function closeForms() {
		creating = null;
		editing = null;
		passwordFor = null;
	}

	async function submit(event: SubmitEvent, save: () => Promise<void>) {
		event.preventDefault();
		saving = true;
		formError = '';
		try {
			await save();
		} catch (err) {
			formError = err instanceof Error ? err.message : String(err);
		} finally {
			saving = false;
		}
	}

	const create = (event: SubmitEvent) =>
		submit(event, async () => {
			if (!creating) return;
			if (!isValidPhone(creating.phone)) throw new Error(m['admin.phone_invalid']({}));
			await userService.create({
				...info(creating),
				password: creating.password,
				role: creating.role
			});
			creating = null;
			directory?.notify(m['admin.created']({}));
			await directory?.reload();
		});

	const saveInfo = (event: SubmitEvent) =>
		submit(event, async () => {
			if (!editing) return;
			if (!isValidPhone(editing.phone)) throw new Error(m['admin.phone_invalid']({}));
			directory?.replace(await userService.update(editing.id, info(editing)));
			editing = null;
			directory?.notify(m['admin.updated']({}));
		});

	const savePassword = (event: SubmitEvent) =>
		submit(event, async () => {
			if (!passwordFor) return;
			directory?.replace(await userService.setPassword(passwordFor.id, password));
			passwordFor = null;
			directory?.notify(m['admin.password_done']({}));
		});

	async function confirmDelete() {
		if (!deleting) return;
		saving = true;
		try {
			if (deleting.length === 1) {
				await userService.remove(deleting[0].id);
				directory?.notify(m['admin.deleted']({}));
				await directory?.reload();
			} else {
				await directory?.runBulk(
					deleting,
					(user) => userService.remove(user.id),
					(count) => m['admin.bulk_deleted']({ count }),
					true
				);
			}
		} catch (err) {
			directory?.fail(err);
		} finally {
			deleting = null;
			saving = false;
		}
	}

	function runBulk(
		targets: ManagedUser[],
		action: (user: ManagedUser) => Promise<ManagedUser | void>
	) {
		directory?.runBulk(targets, action, (count) => m['admin.bulk_updated']({ count }));
	}

	const tones = {
		ok: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400',
		warn: 'bg-amber-500/15 text-amber-600 dark:text-amber-400',
		bad: 'bg-destructive/15 text-destructive',
		muted: 'bg-muted text-muted-foreground'
	};
</script>

<PageTitle parts={[m['admin.users_title']({}), m['admin.panel']({})]} />

{#snippet badge(text: string, tone: keyof typeof tones)}
	<span class="inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium {tones[tone]}">
		{text}
	</span>
{/snippet}

{#snippet head(sort: Sort)}
	<SortHeader label={m['admin.user']({})} field="email" order={sort.order} onSort={sort.set} />
	<span>{m['admin.phone']({})}</span>
	<span>{m['admin.status']({})}</span>
	<span>{m['admin.sign_in']({})}</span>
	<span></span>
{/snippet}

{#snippet row(user: ManagedUser)}
	<div
		class="flex min-w-0 items-center gap-2"
		role="presentation"
		oncontextmenu={(event) => openMenu(event, user)}
	>
		<div class="min-w-0 flex-1"><UserIdentity {user} self={isSelf(user)} /></div>
		<Button
			variant="ghost"
			size="icon"
			class="shrink-0 md:hidden"
			aria-label={m['admin.actions']({})}
			onclick={(event: MouseEvent) => openMenu(event, user)}
		>
			<MoreVertical class="size-4" />
		</Button>
	</div>
	<span class="hidden whitespace-nowrap text-muted-foreground md:block">{user.phone ?? '—'}</span>
	<div class="flex flex-wrap gap-1">
		{#if user.active === false}
			{@render badge(m['admin.status_locked']({}), 'bad')}
		{:else}
			{@render badge(m['admin.status_active']({}), 'ok')}
		{/if}
		{#if user.email_verified}
			{@render badge(m['admin.email_verified']({}), 'muted')}
		{:else}
			{@render badge(m['admin.unverified']({}), 'warn')}
		{/if}
	</div>
	<div class="flex flex-wrap gap-1">
		{#if user.has_password}{@render badge(m['admin.method_password']({}), 'muted')}{/if}
		{#if user.google_linked}{@render badge(m['admin.method_google']({}), 'muted')}{/if}
	</div>
	<Button
		variant="ghost"
		size="icon"
		class="hidden md:inline-flex"
		aria-label={m['admin.actions']({})}
		title={m['admin.actions']({})}
		onclick={(event: MouseEvent) => openMenu(event, user)}
	>
		<MoreVertical class="size-4" />
	</Button>
{/snippet}

{#snippet bulk(users: ManagedUser[])}
	{@const others = users.filter((user) => !isSelf(user))}
	{@const unverified = users.filter((user) => !user.email_verified)}
	{@const active = others.filter((user) => user.active !== false)}
	{@const locked = users.filter((user) => user.active === false)}
	<SelectionBarAction
		label={m['admin.mark_verified']({})}
		icon={BadgeCheck}
		disabled={unverified.length === 0}
		onclick={() => runBulk(unverified, (user) => userService.setEmailVerified(user.id, true))}
	/>
	<SelectionBarAction
		label={m['admin.lock']({})}
		icon={Lock}
		disabled={active.length === 0}
		onclick={() => runBulk(active, (user) => userService.setActive(user.id, false))}
	/>
	<SelectionBarAction
		label={m['admin.unlock']({})}
		icon={LockOpen}
		disabled={locked.length === 0}
		onclick={() => runBulk(locked, (user) => userService.setActive(user.id, true))}
	/>
	<SelectionBarAction
		label={m['admin.revoke_sessions']({})}
		icon={LogOut}
		onclick={() => runBulk(users, (user) => userService.revokeSessions(user.id))}
	/>
	<SelectionBarAction
		label={m['admin.delete']({})}
		icon={Trash2}
		danger
		disabled={others.length === 0}
		onclick={() => (deleting = others)}
	/>
{/snippet}

{#snippet actions()}
	<Button
		onclick={() => {
			formError = '';
			creating = {
				email: '',
				password: '',
				first_name: '',
				last_name: '',
				phone: '',
				role: 'user'
			};
		}}
	>
		<Plus class="size-4" />
		{m['admin.add_user']({})}
	</Button>
{/snippet}

<UserDirectory
	bind:this={directory}
	title={m['admin.users_title']({})}
	description={(count) => m['admin.users_description']({ count })}
	icon={Users}
	{columns}
	{head}
	{row}
	{actions}
	{bulk}
	roleFilter
/>

<ContextMenu bind:menu />

{#snippet dialog(open: boolean, title: string, body: Snippet)}
	<Dialog.Root {open} onOpenChange={(next) => !next && closeForms()}>
		<Dialog.Portal>
			<Dialog.Overlay class="fixed inset-0 z-50 bg-black/50" />
			<Dialog.Content
				class="fixed top-1/2 left-1/2 z-50 max-h-[calc(100vh-2rem)] w-[calc(100vw-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-lg border bg-background p-6 shadow-xl outline-none"
			>
				<div class="mb-4 flex items-center justify-between">
					<Dialog.Title class="text-lg font-semibold">{title}</Dialog.Title>
					<Dialog.Close
						class="flex size-8 items-center justify-center rounded-md hover:bg-accent"
						aria-label={m['files.close']({})}
					>
						<X class="size-4" />
					</Dialog.Close>
				</div>
				{@render body()}
			</Dialog.Content>
		</Dialog.Portal>
	</Dialog.Root>
{/snippet}

{#snippet infoFields(form: Info)}
	<div class="space-y-2">
		<Label for="user-email">Email</Label>
		<Input id="user-email" type="email" autocomplete="off" required bind:value={form.email} />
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
{/snippet}

{#snippet formFooter()}
	{#if formError}
		<p class="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{formError}</p>
	{/if}
	<div class="flex justify-end gap-2 pt-2">
		<Button type="button" variant="ghost" onclick={closeForms}>{m['admin.cancel']({})}</Button>
		<Button type="submit" disabled={saving}>{m['admin.save']({})}</Button>
	</div>
{/snippet}

{#snippet createBody()}
	{#if creating}
		<form class="space-y-4" onsubmit={create}>
			{@render infoFields(creating)}
			<div class="space-y-2">
				<Label for="user-password">{m['admin.password']({})}</Label>
				<PasswordInput
					id="user-password"
					autocomplete="new-password"
					required
					bind:value={creating.password}
				/>
			</div>
			<div class="space-y-2">
				<Label for="user-role">{m['admin.role']({})}</Label>
				<select
					id="user-role"
					class="h-9 w-full rounded-md border bg-background pr-8 pl-3 text-sm"
					bind:value={creating.role}
				>
					<option value="user">{m['admin.role_user']({})}</option>
					<option value="admin">{m['admin.role_admin']({})}</option>
				</select>
			</div>
			{@render formFooter()}
		</form>
	{/if}
{/snippet}

{#snippet editBody()}
	{#if editing}
		<form class="space-y-4" onsubmit={saveInfo}>
			{@render infoFields(editing)}
			{@render formFooter()}
		</form>
	{/if}
{/snippet}

{#snippet passwordBody()}
	{#if passwordFor}
		<form class="space-y-4" onsubmit={savePassword}>
			<p class="text-sm text-muted-foreground">
				{passwordFor.email} · {m['admin.password_description']({})}
			</p>
			<div class="space-y-2">
				<Label for="new-password">{m['admin.password_new']({})}</Label>
				<PasswordInput
					id="new-password"
					autocomplete="new-password"
					required
					bind:value={password}
				/>
			</div>
			{@render formFooter()}
		</form>
	{/if}
{/snippet}

{@render dialog(creating !== null, m['admin.add_user']({}), createBody)}
{@render dialog(editing !== null, m['admin.edit_info']({}), editBody)}
{@render dialog(passwordFor !== null, m['admin.set_password']({}), passwordBody)}

<Dialog.Root open={deleting !== null} onOpenChange={(open) => !open && (deleting = null)}>
	<Dialog.Portal>
		<Dialog.Overlay class="fixed inset-0 z-50 bg-black/50" />
		<Dialog.Content
			class="fixed top-1/2 left-1/2 z-50 w-[calc(100vw-2rem)] max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-lg border bg-background p-6 shadow-xl outline-none"
		>
			{#if deleting}
				<Dialog.Title class="text-lg font-semibold">
					{deleting.length === 1
						? m['admin.delete_title']({})
						: m['admin.bulk_delete_title']({ count: deleting.length })}
				</Dialog.Title>
				<Dialog.Description class="mt-2 text-sm text-muted-foreground">
					{deleting.length === 1
						? m['admin.delete_description']({ email: deleting[0].email })
						: m['admin.bulk_delete_description']({ count: deleting.length })}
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
