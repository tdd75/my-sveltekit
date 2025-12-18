// Vitest has no SvelteKit dev server, which is what fills `$app/env/public`.
(globalThis as { __sveltekit_dev?: { env: Record<string, string> } }).__sveltekit_dev ??= {
	env: {}
};
