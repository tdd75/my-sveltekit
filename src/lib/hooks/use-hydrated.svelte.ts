import { onMount } from 'svelte';

/** False until the page's JS runs, so a form can't submit natively and put its fields in the URL. */
export function useHydrated() {
	let hydrated = $state(false);
	onMount(() => {
		hydrated = true;
	});
	return {
		get current() {
			return hydrated;
		}
	};
}
