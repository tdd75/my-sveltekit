import { SvelteSet } from 'svelte/reactivity';

/** Reactive set of selected keys where a shift-click selects a range, like in a file manager. */
export class Selection<K> extends SvelteSet<K> {
	#anchor: K | null = null;

	/** Toggles `key`; with `range`, gives everything between it and the last toggled key in `order` the same state. */
	toggle(key: K, order: readonly K[], range = false) {
		const on = !this.has(key);
		const from = range && this.#anchor !== null ? order.indexOf(this.#anchor) : -1;
		const to = order.indexOf(key);
		const keys =
			from < 0 || to < 0 ? [key] : order.slice(Math.min(from, to), Math.max(from, to) + 1);
		for (const item of keys) {
			if (on) this.add(item);
			else this.delete(item);
		}
		this.#anchor = key;
	}

	/** Selects every key in `order`, or clears the selection when all of them are selected. */
	toggleAll(order: readonly K[]) {
		if (order.length > 0 && order.every((key) => this.has(key))) this.clear();
		else for (const key of order) this.add(key);
	}

	clear() {
		this.#anchor = null;
		super.clear();
	}
}
