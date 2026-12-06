import * as m from '#lib/paraglide/messages.js';

import { apiClient } from './api-client';

export type Role = 'admin' | 'user';

export interface ManagedUser {
	id: number;
	email: string;
	display_name?: string | null;
	first_name?: string | null;
	last_name?: string | null;
	phone?: string | null;
	avatar?: string | null;
	role: string;
	email_verified?: boolean;
	active?: boolean;
	has_password?: boolean;
	google_linked?: boolean;
	storage_quota_bytes?: number | null;
	created_at?: string | null;
	updated_at?: string | null;
	storage?: UserStorage;
}

export interface UserStorage {
	file_count: number;
	used_bytes: number;
	shared_count: number;
	quota_bytes?: number | null;
}

export interface AdminStats {
	user_count: number;
	admin_count: number;
	file_count: number;
	used_bytes: number;
	shared_count: number;
}

export interface UserList {
	items: ManagedUser[];
	count: number;
}

export interface UserQuery {
	page: number;
	pageSize: number;
	email?: string;
	role?: Role | '';
	orderBy?: string;
}

export interface UserInfo {
	email?: string;
	first_name?: string | null;
	last_name?: string | null;
	phone?: string | null;
}

export interface UserInput extends UserInfo {
	password?: string;
	role?: Role;
}

async function json<T>(response: Response): Promise<T> {
	if (!response.ok) {
		const error = await response.json().catch(() => ({}));
		throw new Error(error.message || m['admin.error_failed']({}));
	}
	return response.json();
}

async function put(id: number, action: string, body: unknown): Promise<ManagedUser> {
	return json(await apiClient.put(`/api/v1/user/${id}/${action}/`, { body: JSON.stringify(body) }));
}

export const userService = {
	async list(query: UserQuery): Promise<UserList> {
		const params = new URLSearchParams({
			page: String(query.page),
			page_size: String(query.pageSize),
			order_by: query.orderBy || '-id'
		});
		if (query.email) params.set('email', query.email);
		if (query.role) params.set('role', query.role);
		return json(await apiClient.get(`/api/v1/user/?${params}`));
	},

	async create(input: UserInput): Promise<ManagedUser> {
		return json(await apiClient.post('/api/v1/user/', { body: JSON.stringify(input) }));
	},

	async update(id: number, input: UserInfo): Promise<ManagedUser> {
		return json(await apiClient.patch(`/api/v1/user/${id}/`, { body: JSON.stringify(input) }));
	},

	async remove(id: number): Promise<void> {
		const response = await apiClient.delete(`/api/v1/user/${id}/`);
		if (!response.ok) await json(response);
	},

	setPassword(id: number, password: string): Promise<ManagedUser> {
		return put(id, 'password', { password });
	},

	setActive(id: number, active: boolean): Promise<ManagedUser> {
		return put(id, 'status', { active });
	},

	setEmailVerified(id: number, verified: boolean): Promise<ManagedUser> {
		return put(id, 'email-verification', { verified });
	},

	setRole(id: number, role: Role): Promise<ManagedUser> {
		return put(id, 'role', { role });
	},

	/** `null` falls back to the default quota. */
	setQuota(id: number, quotaBytes: number | null): Promise<ManagedUser> {
		return put(id, 'quota', { quota_bytes: quotaBytes });
	},

	async revokeSessions(id: number): Promise<void> {
		const response = await apiClient.delete(`/api/v1/user/${id}/sessions/`);
		if (!response.ok) await json(response);
	},

	async stats(): Promise<AdminStats> {
		return json(await apiClient.get('/api/v1/admin/stats/'));
	}
};
