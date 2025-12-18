import { createQuery } from '@tanstack/svelte-query';
import { listPasskeys, type Passkey } from '#lib/services/passkey.js';
import { authStore } from '#lib/stores/auth.svelte.js';

export const PASSKEYS_KEY = ['user', 'passkeys'] as const;

export function usePasskeys() {
	return createQuery<Passkey[], Error>(() => ({
		queryKey: PASSKEYS_KEY,
		queryFn: listPasskeys,
		enabled: authStore.isAuthenticated
	}));
}
