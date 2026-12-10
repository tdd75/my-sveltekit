<script lang="ts">
	import { onMount } from 'svelte';
	import { ArrowDown, ArrowRight, Folder, HardDrive, LoaderCircle } from '@lucide/svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Card, CardContent, CardHeader, CardTitle } from '#lib/components/ui/card/index.js';
	import { MoveDialog } from '#lib/components/app/move-dialog/index.js';
	import DriveFolderDialog from '#lib/components/app/drive-folder-dialog.svelte';
	import { driveService, type DriveDirection, type DriveStatus } from '#lib/services/drive.js';
	import { driveTransfer } from '#lib/stores/drive-transfer.svelte.js';
	import * as m from '#lib/paraglide/messages.js';

	let { notice = '' }: { notice?: string } = $props();

	let status = $state<DriveStatus | null>(null);
	let error = $state('');
	let confirmDisconnect = $state(false);

	let direction = $state<DriveDirection>('from_drive');
	// Nothing is picked up front, so a whole drive is never copied by accident.
	let driveFolder = $state<{ id: string | null; name: string } | null>(null);
	let appFolder = $state<{ id: number | null; name: string } | null>(null);
	let choosingDrive = $state(false);
	let turns = $state(0);
	let choosingApp = $state(false);

	const fromDrive = $derived(direction === 'from_drive');
	const driveSide = $derived({
		label: m['drive.title']({}),
		name: driveFolder?.name,
		pick: () => (choosingDrive = true)
	});
	const appSide = $derived({
		label: m['drive.antaru']({}),
		name: appFolder?.name,
		pick: () => (choosingApp = true)
	});
	const sides = $derived(fromDrive ? [driveSide, appSide] : [appSide, driveSide]);

	onMount(async () => {
		try {
			status = await driveService.status();
		} catch (e) {
			error = (e as Error).message;
		}
		driveTransfer.resume();
	});

	function swap() {
		direction = fromDrive ? 'to_drive' : 'from_drive';
		turns += 1;
	}

	async function transfer() {
		if (!driveFolder || !appFolder) return;
		const [drive, app] = [driveFolder, appFolder];
		error = '';
		try {
			await driveTransfer.start(() =>
				driveService.transfer({
					direction,
					drive_folder_id: drive.id,
					folder_id: app.id
				})
			);
		} catch (e) {
			error = (e as Error).message;
		}
	}

	async function disconnect() {
		if (!confirmDisconnect) {
			confirmDisconnect = true;
			return;
		}
		try {
			await driveService.disconnect();
			confirmDisconnect = false;
			status = await driveService.status();
		} catch (e) {
			error = (e as Error).message;
		}
	}
</script>

<Card>
	<CardHeader>
		<CardTitle class="flex items-center gap-2">
			<HardDrive class="size-5" />
			{m['drive.title']({})}
		</CardTitle>
	</CardHeader>
	<CardContent class="space-y-4">
		{#if notice}
			<p class="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{notice}</p>
		{/if}

		{#if !status}
			{#if !error}
				<div class="flex justify-center py-6">
					<LoaderCircle class="size-5 animate-spin text-muted-foreground" />
				</div>
			{/if}
		{:else if !status.available}
			<p class="text-sm text-muted-foreground">{m['drive.unavailable']({})}</p>
		{:else if !status.connected}
			<Button href={driveService.connectUrl} data-sveltekit-reload>
				{m['drive.connect']({})}
			</Button>
		{:else}
			<div class="flex flex-wrap items-center gap-3 rounded-md border px-3 py-3">
				<div class="min-w-0 flex-1">
					<p class="text-sm font-medium">{m['drive.connected_as']({})}</p>
					<p class="truncate text-xs text-muted-foreground">{status.email}</p>
				</div>
				{#if confirmDisconnect}
					<Button variant="ghost" size="sm" onclick={() => (confirmDisconnect = false)}>
						{m['drive.cancel']({})}
					</Button>
				{/if}
				<Button
					variant={confirmDisconnect ? 'destructive' : 'ghost'}
					size="sm"
					onclick={disconnect}
				>
					{confirmDisconnect ? m['drive.disconnect_confirm']({}) : m['drive.disconnect']({})}
				</Button>
			</div>

			<div class="flex flex-col items-stretch gap-4 py-2 sm:flex-row sm:items-center">
				{#each sides as side, index (side.label)}
					{#if index === 1}
						<Button
							variant="outline"
							size="icon"
							class="shrink-0 self-center rounded-full shadow-sm"
							aria-label={m['drive.swap']({})}
							title={m['drive.swap']({})}
							disabled={driveTransfer.running}
							onclick={swap}
						>
							<span
								class="transition-transform duration-300"
								style:transform="rotate({turns * 360}deg)"
							>
								<ArrowDown class="size-5 sm:hidden" />
								<ArrowRight class="hidden size-5 sm:block" />
							</span>
						</Button>
					{/if}
					<Button
						variant="outline"
						class="h-auto min-w-0 flex-1 flex-col items-start gap-0.5 py-2"
						disabled={driveTransfer.running}
						onclick={side.pick}
					>
						<span class="text-xs text-muted-foreground">{side.label}</span>
						<span
							class="flex w-full min-w-0 items-center gap-2 {side.name
								? ''
								: 'text-muted-foreground'}"
						>
							<Folder class="size-4 shrink-0" />
							<span class="truncate">{side.name ?? m['drive.pick_folder']({})}</span>
						</span>
					</Button>
				{/each}
			</div>

			{#if driveTransfer.progress}
				{@const progress = driveTransfer.progress}
				<div class="space-y-1.5">
					{#if progress.status === 'running'}
						<div class="h-1.5 overflow-hidden rounded-full bg-muted">
							<div
								class="h-full rounded-full bg-primary transition-[width] duration-500"
								style:width="{Math.max(progress.percent, 3)}%"
							></div>
						</div>
					{/if}
					{#if progress.message}
						<p
							class="text-sm {progress.status === 'failed'
								? 'text-destructive'
								: 'text-muted-foreground'}"
						>
							{progress.message}
						</p>
					{/if}
				</div>
			{/if}

			<div class="flex justify-center">
				{#if driveTransfer.running}
					<Button
						variant="outline"
						class="min-w-32"
						disabled={driveTransfer.cancelling}
						onclick={() => driveTransfer.cancel()}
					>
						{driveTransfer.cancelling ? m['task.cancelling']({}) : m['task.cancel']({})}
					</Button>
				{:else}
					<Button class="min-w-32" disabled={!driveFolder || !appFolder} onclick={transfer}>
						{m['drive.transfer']({})}
					</Button>
				{/if}
			</div>
		{/if}

		{#if error}
			<p class="text-sm text-destructive">{error}</p>
		{/if}
	</CardContent>
</Card>

<DriveFolderDialog
	bind:open={choosingDrive}
	title={fromDrive ? m['drive.choose_source']({}) : m['drive.choose_destination']({})}
	description={fromDrive ? m['drive.source_hint']({}) : m['drive.destination_hint']({})}
	onPick={(folder) => (driveFolder = folder)}
/>

<MoveDialog
	bind:open={choosingApp}
	from={appFolder?.id ?? null}
	movingFolderIds={[]}
	count={0}
	anywhere
	title={fromDrive ? m['drive.choose_destination']({}) : m['drive.choose_source']({})}
	description={fromDrive ? m['drive.destination_hint']({}) : m['drive.source_hint']({})}
	confirmLabel={m['drive.pick_here']({})}
	onMove={(target) => (appFolder = target)}
/>
