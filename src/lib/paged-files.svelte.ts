import type { StoredFile } from '#lib/services/file.js';

type Fetch = (page: number, query: string) => Promise<{ items: StoredFile[]; count: number }>;

/** A searchable file list that loads page by page as the user scrolls. */
export class PagedFiles {
	items = $state<StoredFile[]>([]);
	count = $state(0);
	loading = $state(true);
	loadingMore = $state(false);
	query = $state('');
	private loadId = 0;
	private searchTimer: ReturnType<typeof setTimeout> | undefined;

	constructor(
		private fetch: Fetch,
		private pageSize: number
	) {}

	get hasMore() {
		return this.items.length < this.count;
	}

	async load(reset = true) {
		const id = ++this.loadId;
		const page = reset ? 1 : Math.floor(this.items.length / this.pageSize) + 1;
		if (reset) this.loading = true;
		else this.loadingMore = true;
		try {
			const list = await this.fetch(page, this.query);
			if (id !== this.loadId) return;
			this.items = reset ? list.items : [...this.items, ...list.items];
			this.count = list.count;
		} catch {
			if (id === this.loadId && reset) this.items = [];
		} finally {
			if (id === this.loadId) this.loading = this.loadingMore = false;
		}
	}

	loadMore = () => {
		if (!this.loading && !this.loadingMore && this.hasMore) this.load(false);
	};

	search(value: string) {
		this.query = value;
		clearTimeout(this.searchTimer);
		this.searchTimer = setTimeout(() => this.load(), 250);
	}

	reset() {
		clearTimeout(this.searchTimer);
		this.query = '';
		this.load();
	}

	destroy() {
		clearTimeout(this.searchTimer);
	}

	drop(id: number) {
		const before = this.items.length;
		this.items = this.items.filter((item) => item.id !== id);
		this.count -= before - this.items.length;
	}

	/** Swaps in a changed copy of a file already in the list. */
	replace(file: StoredFile) {
		const index = this.items.findIndex((item) => item.id === file.id);
		if (index >= 0) this.items[index] = { ...this.items[index], ...file };
	}
}

/** Calls `onVisible` each time the element scrolls into view, e.g. to load the next page. */
export function whenVisible(node: HTMLElement, onVisible: () => void) {
	let callback = onVisible;
	const observer = new IntersectionObserver((entries) => {
		if (entries[0].isIntersecting) callback();
	});
	observer.observe(node);
	return {
		update: (next: () => void) => (callback = next),
		destroy: () => observer.disconnect()
	};
}
