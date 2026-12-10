<script lang="ts" module>
	import type { Component } from 'svelte';

	export interface MenuAction {
		label: string;
		// eslint-disable-next-line @typescript-eslint/no-explicit-any
		icon?: Component<any>;
		onSelect: () => void;
		danger?: boolean;
		disabled?: boolean;
	}

	export type MenuEntry = MenuAction | 'separator';

	/** Opens at `x`/`y` in viewport pixels, flipped to stay on screen. */
	export interface MenuState {
		x: number;
		y: number;
		entries: MenuEntry[];
	}
</script>

<script lang="ts">
	let { menu = $bindable(null) }: { menu: MenuState | null } = $props();

	let element = $state<HTMLDivElement>();
	let position = $state({ x: 0, y: 0 });
	let returnFocus: HTMLElement | null = null;

	$effect(() => {
		if (!menu || !element) return;
		const rect = element.getBoundingClientRect();
		const below = menu.y + rect.height <= window.innerHeight - 8;
		position = {
			x: Math.max(8, Math.min(menu.x, window.innerWidth - rect.width - 8)),
			y: below ? menu.y : Math.max(8, menu.y - rect.height)
		};
		returnFocus = document.activeElement as HTMLElement | null;
		element.querySelector<HTMLElement>('[role="menuitem"]:not(:disabled)')?.focus({
			preventScroll: true
		});
	});

	function close(restoreFocus = false) {
		menu = null;
		if (restoreFocus) returnFocus?.focus({ preventScroll: true });
	}

	function items() {
		return Array.from(
			element?.querySelectorAll<HTMLElement>('[role="menuitem"]:not(:disabled)') ?? []
		);
	}

	function onKeydown(event: KeyboardEvent) {
		event.stopPropagation();
		const list = items();
		const index = list.indexOf(document.activeElement as HTMLElement);
		if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
			event.preventDefault();
			const step = event.key === 'ArrowDown' ? 1 : -1;
			list[(index + step + list.length) % list.length]?.focus();
		} else if (event.key === 'Home' || event.key === 'End') {
			event.preventDefault();
			list[event.key === 'Home' ? 0 : list.length - 1]?.focus();
		} else if (event.key === 'Escape' || event.key === 'Tab') {
			event.preventDefault();
			close(true);
		}
	}

	function onOutside(event: Event) {
		if (menu && !element?.contains(event.target as Node)) close();
	}

	function select(action: MenuAction) {
		close(true);
		action.onSelect();
	}
</script>

<svelte:window
	onpointerdowncapture={onOutside}
	onresize={() => close()}
	onblur={() => close()}
	onscrollcapture={(event) => !element?.contains(event.target as Node) && close()}
/>

{#if menu}
	<div
		bind:this={element}
		role="menu"
		tabindex="-1"
		class="fixed z-[70] max-h-[calc(100dvh-1rem)] min-w-52 overflow-y-auto rounded-md border bg-popover p-1 text-popover-foreground shadow-lg outline-none"
		style="left: {position.x}px; top: {position.y}px"
		onkeydown={onKeydown}
		oncontextmenu={(event) => event.preventDefault()}
	>
		{#each menu.entries as entry, index (index)}
			{#if entry === 'separator'}
				<div role="separator" class="-mx-1 my-1 h-px bg-border"></div>
			{:else}
				{@const Icon = entry.icon}
				<button
					type="button"
					role="menuitem"
					disabled={entry.disabled}
					class="flex w-full items-center gap-3 rounded-sm px-2 py-1.5 text-left text-sm outline-none select-none hover:bg-accent focus-visible:bg-accent disabled:pointer-events-none disabled:opacity-50 {entry.danger
						? 'text-destructive hover:bg-destructive/10 focus-visible:bg-destructive/10'
						: ''}"
					onclick={() => select(entry)}
				>
					{#if Icon}<Icon class="size-4 shrink-0" />{:else}<span class="size-4 shrink-0"
						></span>{/if}
					{entry.label}
				</button>
			{/if}
		{/each}
	</div>
{/if}
