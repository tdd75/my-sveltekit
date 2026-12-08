import * as m from '#lib/paraglide/messages.js';

import { apiClient } from './api-client';

export interface SystemConfig {
	key: string;
	value: number;
	default_value: number;
	min: number;
	max: number;
	description: string;
	/** Set only when an admin overrode the default. */
	updated_at: string | null;
}

async function json<T>(response: Response): Promise<T> {
	if (!response.ok) {
		const error = await response.json().catch(() => ({}));
		throw new Error(error.message || m['admin.error_failed']({}));
	}
	return response.json();
}

const path = (key = '') => `/api/v1/admin/config/${key ? `${encodeURIComponent(key)}/` : ''}`;

export const configService = {
	async list(): Promise<SystemConfig[]> {
		return (await json<{ items: SystemConfig[] }>(await apiClient.get(path()))).items;
	},

	async update(key: string, value: number): Promise<SystemConfig> {
		return json(await apiClient.patch(path(key), { body: JSON.stringify({ value }) }));
	},

	/** Drops the override, so the default applies again. */
	async reset(key: string): Promise<void> {
		const response = await apiClient.delete(path(key));
		if (!response.ok) await json(response);
	}
};
