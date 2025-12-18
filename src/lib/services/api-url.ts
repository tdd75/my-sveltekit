// empty: call the API on the same origin (proxied by Vite in dev)
export const API_BASE_URL: string = import.meta.env.VITE_API_URL ?? '';

export function wsUrl(path: string): string {
	const base = API_BASE_URL || window.location.origin;
	return `${base.replace(/^http/, 'ws')}${path}`;
}
