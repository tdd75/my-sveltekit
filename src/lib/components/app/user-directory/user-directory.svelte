<script module lang="ts">
	export interface Sort {
		order: string;
		set: (next: string) => void;
	}
</script>

<script lang="ts">
	import { onMount, type Component, type Snippet } from 'svelte';
	import { SvelteSet } from 'svelte/reactivity';
	import { Card, CardContent } from '#lib/components/ui/card/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { SelectionBar } from '#lib/components/app/selection-bar/index.js';
	import { userService, type ManagedUser, type Role } from '#lib/services/user.js';
	import * as m from '#lib/paraglide/messages.js';
	import { ArrowUpDown, ChevronLeft, ChevronRight, Search } from '@lucide/svelte';

	interface Props {
		title: string;
		description: (count: number) => string;
		// eslint-disable-next-line @typescript-eslint/no-explicit-any
		icon: Component<any>;
		/** Same grid template for the header and every row, applied from `md` up. */
		columns: string;
		/** Header cells; `sort` lets a column header change the order. */
		head: Snippet<[Sort]>;
		row: Snippet<[ManagedUser]>;
		actions?: Snippet;
		/** Bulk actions for the selected users; enables row checkboxes. */
		bulk?: Snippet<[ManagedUser[]]>;
		roleFilter?: boolean;
	}

	let {
		title,
		description,
		icon: Icon,
		columns,
		head,
		row,
		actions,
		bulk,
		roleFilter = false
	}: Props = $props();

	const pageSizes = [10, 20, 50, 100];
	const sorts = [
		{ value: '-id', label: m['admin.sort_newest']({}) },
		{ value: 'id', label: m['admin.sort_oldest']({}) },
		{ value: 'email', label: m['admin.sort_email_asc']({}) },
		{ value: '-email', label: m['admin.sort_email_desc']({}) },
		{ value: 'first_name', label: m['admin.sort_name_asc']({}) }
	];

	let users = $state<ManagedUser[]>([]);
	let count = $state(0);
	let page = $state(1);
	let pageSize = $state(20);
	let email = $state('');
	let role = $state<Role | ''>('');
	let orderBy = $state('-id');
	let loading = $state(true);
	let error = $state('');
	let notice = $state('');
	let noticeTimer: ReturnType<typeof setTimeout> | undefined;
	let searchTimer: ReturnType<typeof setTimeout> | undefined;
	let loadId = 0;

	const selected = new SvelteSet<number>();
	const selectedUsers = $derived(users.filter((user) => selected.has(user.id)));
	const gridColumns = $derived(bulk ? `1.25rem ${columns}` : columns);

	const totalPages = $derived(Math.max(1, Math.ceil(count / pageSize)));

	export async function reload() {
		const id = ++loadId;
		loading = true;
		error = '';
		try {
			const list = await userService.list({ page, pageSize, email: email.trim(), role, orderBy });
			if (id !== loadId) return;
			if (list.items.length === 0 && page > 1) {
				page = Math.max(1, Math.ceil(list.count / pageSize));
				return reload();
			}
			users = list.items;
			count = list.count;
			for (const id of selected) {
				if (!users.some((user) => user.id === id)) selected.delete(id);
			}
		} catch (err) {
			if (id === loadId) fail(err);
		} finally {
			if (id === loadId) loading = false;
		}
	}

	/** Swaps in a user returned by an action, keeping the list where it is. */
	export function replace(user: ManagedUser) {
		users = users.map((item) => (item.id === user.id ? user : item));
	}

	export function notify(text: string) {
		error = '';
		notice = text;
		clearTimeout(noticeTimer);
		noticeTimer = setTimeout(() => (notice = ''), 3000);
	}

	export function fail(err: unknown) {
		error = err instanceof Error ? err.message : String(err);
	}

	/** Runs an action for each user, then reports how many succeeded and clears the selection. */
	export async function runBulk(
		targets: ManagedUser[],
		action: (user: ManagedUser) => Promise<ManagedUser | void>,
		done: (count: number) => string,
		reloadAfter = false
	) {
		const results = await Promise.allSettled(targets.map(action));
		for (const result of results) {
			if (result.status === 'fulfilled' && result.value) replace(result.value);
		}
		const failed = results.filter((result) => result.status === 'rejected');
		const succeeded = results.length - failed.length;
		selected.clear();
		if (reloadAfter) await reload();
		if (failed.length > 0) {
			fail(
				m['admin.bulk_failed']({
					failed: failed.length,
					count: results.length,
					error: String((failed[0] as PromiseRejectedResult).reason?.message ?? '')
				})
			);
		} else {
			notify(done(succeeded));
		}
	}

	function toggle(id: number) {
		if (selected.has(id)) selected.delete(id);
		else selected.add(id);
	}

	function toggleAll() {
		if (selected.size === users.length) selected.clear();
		else for (const user of users) selected.add(user.id);
	}

	function goTo(next: number) {
		selected.clear();
		page = Math.min(Math.max(1, next), totalPages);
		reload();
	}

	function setOrder(next: string) {
		orderBy = next;
		goTo(1);
	}

	function onSearch() {
		clearTimeout(searchTimer);
		searchTimer = setTimeout(() => goTo(1), 300);
	}

	onMount(() => {
		try {
			const saved = Number(localStorage.getItem('admin.page_size'));
			if (pageSizes.includes(saved)) pageSize = saved;
		} catch {
			// storage unavailable
		}
		reload();
		return () => {
			clearTimeout(noticeTimer);
			clearTimeout(searchTimer);
		};
	});

	function setPageSize() {
		try {
			localStorage.setItem('admin.page_size', String(pageSize));
		} catch {
			// storage unavailable
		}
		goTo(1);
	}
</script>

<div class="mx-auto max-w-6xl px-5 py-8 sm:px-6">
	<div class="mb-6 flex flex-wrap items-end justify-between gap-4">
		<div>
			<h1 class="flex items-center gap-2 text-3xl font-bold">
				<Icon class="size-7" />
				{title}
			</h1>
			<p class="mt-2 text-muted-foreground">{description(count)}</p>
		</div>
		{@render actions?.()}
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
		{#if roleFilter}
			<select
				class="h-9 rounded-md border bg-background pr-8 pl-3 text-sm"
				aria-label={m['admin.role']({})}
				bind:value={role}
				onchange={() => goTo(1)}
			>
				<option value="">{m['admin.all_roles']({})}</option>
				<option value="admin">{m['admin.role_admin']({})}</option>
				<option value="user">{m['admin.role_user']({})}</option>
			</select>
		{/if}
		<label class="relative">
			<ArrowUpDown
				class="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
			/>
			<select
				class="h-9 rounded-md border bg-background pr-8 pl-8 text-sm"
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
		<p class="mb-4 rounded-md bg-destructive/10 p-3 text-sm text-destructive" role="alert">
			{error}
		</p>
	{/if}

	<Card>
		<CardContent class="px-0">
			<div
				class="hidden gap-4 border-b px-4 pb-2 text-left text-sm font-medium text-muted-foreground md:grid"
				style="grid-template-columns: {gridColumns}"
			>
				{#if bulk}
					<input
						type="checkbox"
						class="size-4 self-center accent-primary"
						aria-label={m['files.select_all']({})}
						checked={users.length > 0 && selected.size === users.length}
						indeterminate={selected.size > 0 && selected.size < users.length}
						onchange={toggleAll}
					/>
				{/if}
				{@render head({ order: orderBy, set: setOrder })}
			</div>
			{#if loading}
				<div class="animate-pulse divide-y" aria-busy="true" aria-label={m['admin.loading']({})}>
					{#each { length: Math.min(pageSize, 6) }, index (index)}
						<div class="flex items-center gap-3 px-4 py-3">
							<div class="size-9 shrink-0 rounded-full bg-muted"></div>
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
				<ul class="divide-y">
					{#each users as user (user.id)}
						<li
							class={[
								'user-row relative flex flex-col gap-3 px-4 py-3 text-sm transition-colors md:grid md:items-center md:gap-4',
								bulk && 'pl-11',
								selected.has(user.id) && 'bg-primary/5'
							]}
							style="--columns: {gridColumns}"
						>
							{#if bulk}
								<input
									type="checkbox"
									class="absolute top-5.5 left-4 size-4 accent-primary md:static"
									aria-label={m['admin.select_user']({ email: user.email })}
									checked={selected.has(user.id)}
									onchange={() => toggle(user.id)}
								/>
							{/if}
							{@render row(user)}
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
					class="h-9 rounded-md border bg-background pr-8 pl-3 text-foreground"
					bind:value={pageSize}
					onchange={setPageSize}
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

{#if bulk}
	<SelectionBar
		count={selected.size}
		total={users.length}
		onToggleAll={toggleAll}
		onClear={() => selected.clear()}
	>
		{@render bulk(selectedUsers)}
	</SelectionBar>
{/if}

{#if notice}
	<div
		class="fixed left-1/2 {selected.size > 0
			? 'bottom-24'
			: 'bottom-6'} z-[60] max-w-[calc(100vw-2rem)] -translate-x-1/2 rounded-full bg-foreground px-4 py-2 text-sm text-background shadow-lg"
		role="status"
	>
		{notice}
	</div>
{/if}

<style>
	@media (min-width: 48rem) {
		.user-row {
			grid-template-columns: var(--columns);
			padding-left: 1rem;
		}
	}
</style>
