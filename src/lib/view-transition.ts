import { tick } from 'svelte';

/**
 * Runs a DOM update as a view transition so elements sharing a `view-transition-name`
 * morph into each other. Falls back to an instant update where unsupported.
 */
export function morph(update: () => void) {
	const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
	if (!document.startViewTransition || reduce) return update();
	const root = document.documentElement;
	root.classList.add('morphing');
	const transition = document.startViewTransition(async () => {
		update();
		await tick();
	});
	transition.finished.finally(() => root.classList.remove('morphing'));
}
