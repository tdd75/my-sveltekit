import { describe, expect, it } from 'vitest';
import { Selection } from '#lib/selection.svelte.js';

describe('Selection', () => {
	const order = ['a', 'b', 'c', 'd'];

	it('selects a range with shift and clears it the same way', () => {
		const selected = new Selection<string>();
		selected.toggle('a', order);
		selected.toggle('c', order, true);
		expect([...selected]).toEqual(['a', 'b', 'c']);

		selected.toggle('b', order, true);
		expect([...selected]).toEqual(['a']);
	});

	it('toggles everything at once', () => {
		const selected = new Selection<string>();
		selected.toggleAll(order);
		expect(selected.size).toBe(4);
		selected.toggleAll(order);
		expect(selected.size).toBe(0);
	});
});
