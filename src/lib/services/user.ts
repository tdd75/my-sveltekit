import * as m from '#lib/paraglide/messages.js';

import { apiClient } from './api-client';

export type Role = 'admin' | 'user';

export interface ManagedUser {
	id: number;
	email: string;
	first_name?: string | null;
	last_name?: string | null;
	phone?: string | null;
	avatar?: string | null;
	role: string;
	email_verified?: boolean;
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

export interface UserInput {
	email?: string;
	password?: string;
	first_name?: string | null;
	last_name?: string | null;
	phone?: string | null;
	role?: Role;
}

async function json<T>(response: Response): Promise<T> {
	if (!response.ok) {
		const error = await response.json().catch(() => ({}));
		throw new Error(error.message || m['admin.error_failed']({}));
	}
	return response.json();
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

	async update(id: number, input: UserInput): Promise<ManagedUser> {
		return json(await apiClient.patch(`/api/v1/user/${id}/`, { body: JSON.stringify(input) }));
	},

	async remove(id: number): Promise<void> {
		const response = await apiClient.delete(`/api/v1/user/${id}/`);
		if (!response.ok) await json(response);
	},

	async stats(): Promise<AdminStats> {
		return json(await apiClient.get('/api/v1/admin/stats/'));
	}
};
