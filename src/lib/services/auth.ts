// Authentication service for API calls
import * as m from '#lib/paraglide/messages.js';
import { session } from '#lib/stores/session.svelte.js';
import { withTurnstile } from '#lib/services/turnstile.js';
import { getLocale } from '#lib/paraglide/runtime.js';

import { API_BASE_URL } from './api-url';

export class HttpError extends Error {
	constructor(
		message: string,
		readonly status: number
	) {
		super(message);
	}
}

export interface LoginRequest {
	email: string;
	password: string;
	/** Stay signed in after the browser closes. */
	remember?: boolean;
}

export interface RegisterRequest {
	email: string;
	password: string;
	first_name?: string;
	last_name?: string;
	phone?: string;
}

export interface ForgotPasswordRequest {
	email: string;
}

export interface VerifyResetOtpRequest {
	email: string;
	otp: string;
}

export interface ResetPasswordRequest {
	email: string;
	otp: string;
	new_password: string;
}

export interface TokenPair {
	access: string;
	refresh: string;
}

export interface ApiResponse<T> {
	data: T;
	message?: string;
}

export interface ApiError {
	message: string;
	errors?: Record<string, string[]>;
}

export interface UserProfile {
	id: number;
	email: string;
	display_name?: string;
	first_name?: string;
	last_name?: string;
	phone?: string;
	avatar?: string | null;
	role: string;
	email_verified: boolean;
	has_password?: boolean;
	google_linked?: boolean;
	created_at: string;
	updated_at: string;
}

export function isAdmin(profile: { role?: string } | null | undefined): boolean {
	return profile?.role?.toLowerCase() === 'admin';
}

export function canStoreFiles(profile: UserProfile | null | undefined): boolean {
	return !!profile?.email_verified;
}

export interface UpdateProfileRequest {
	display_name?: string;
	first_name?: string;
	last_name?: string;
	phone?: string;
	/** Upload id from `uploadService.uploadFile`; `null` removes the avatar. */
	avatar_upload_id?: number | null;
}

export interface ChangePasswordRequest {
	/** Left out when the account has no password yet. */
	old_password?: string;
	new_password: string;
}

export function withApiHeaders(headers?: HeadersInit): Headers {
	const mergedHeaders = new Headers(headers);
	mergedHeaders.set('Accept-Language', getLocale());

	return mergedHeaders;
}

class AuthService {
	async login(data: LoginRequest): Promise<void> {
		const response = await fetch(`${API_BASE_URL}/api/v1/auth/login/`, {
			method: 'POST',
			headers: await withTurnstile(withApiHeaders({ 'Content-Type': 'application/json' }), 'login'),
			credentials: 'include', // Important: send cookies
			body: JSON.stringify(data)
		});

		if (!response.ok) {
			const error = await response.json().catch(() => ({}));
			throw new HttpError(error.message || 'Login failed', response.status);
		}

		// Tokens are set as httpOnly cookies by backend
	}

	async register(data: RegisterRequest): Promise<void> {
		const response = await fetch(`${API_BASE_URL}/api/v1/auth/register/`, {
			method: 'POST',
			headers: await withTurnstile(
				withApiHeaders({ 'Content-Type': 'application/json' }),
				'register'
			),
			credentials: 'include', // Important: send cookies
			body: JSON.stringify(data)
		});

		if (!response.ok) {
			const error = await response.json();
			throw new Error(error.message || 'Registration failed');
		}

		// Tokens are set as httpOnly cookies by backend
	}

	async forgotPassword(data: ForgotPasswordRequest): Promise<void> {
		const response = await fetch(`${API_BASE_URL}/api/v1/auth/forgot-password/`, {
			method: 'POST',
			headers: await withTurnstile(
				withApiHeaders({ 'Content-Type': 'application/json' }),
				'forgot_password'
			),
			credentials: 'include',
			body: JSON.stringify(data)
		});

		if (!response.ok) {
			const error = await response.json();
			throw new Error(error.message || m['forgot_password.error_generic']({}));
		}
	}

	/** Confirms the emailed sign-up code; `signed_in` is false when it was already confirmed. */
	async verifyEmailCode(data: { email: string; code: string }): Promise<{ signed_in: boolean }> {
		const response = await fetch(`${API_BASE_URL}/api/v1/auth/verify-email-code/`, {
			method: 'POST',
			headers: withApiHeaders({ 'Content-Type': 'application/json' }),
			credentials: 'include',
			body: JSON.stringify(data)
		});
		if (!response.ok) {
			const error = await response.json().catch(() => ({}));
			throw new Error(error.message || m['verify_code.error_generic']({}));
		}
		return response.json();
	}

	async resendVerification(email: string): Promise<void> {
		const response = await fetch(`${API_BASE_URL}/api/v1/auth/resend-verification/`, {
			method: 'POST',
			headers: await withTurnstile(
				withApiHeaders({ 'Content-Type': 'application/json' }),
				'resend_verification'
			),
			credentials: 'include',
			body: JSON.stringify({ email })
		});
		if (!response.ok) {
			const error = await response.json().catch(() => ({}));
			throw new Error(error.message || m['verify_code.error_generic']({}));
		}
	}

	async verifyResetOtp(data: VerifyResetOtpRequest): Promise<void> {
		const response = await fetch(`${API_BASE_URL}/api/v1/auth/verify-reset-otp/`, {
			method: 'POST',
			headers: withApiHeaders({ 'Content-Type': 'application/json' }),
			credentials: 'include',
			body: JSON.stringify(data)
		});
		if (!response.ok) {
			const error = await response.json().catch(() => ({}));
			throw new Error(error.message || m['forgot_password.error_generic']({}));
		}
	}

	async resetPassword(data: ResetPasswordRequest): Promise<void> {
		const response = await fetch(`${API_BASE_URL}/api/v1/auth/reset-password/`, {
			method: 'POST',
			headers: withApiHeaders({ 'Content-Type': 'application/json' }),
			credentials: 'include',
			body: JSON.stringify(data)
		});

		if (!response.ok) {
			const error = await response.json().catch(() => ({}));
			throw new Error(error.message || m['forgot_password.error_generic']({}));
		}
	}

	private refreshing: Promise<void> | null = null;
	private loggingOut = false;

	// Requests that hit 401 together share one refresh call.
	refreshAccessToken(): Promise<void> {
		this.refreshing ??= this.requestRefresh().finally(() => (this.refreshing = null));
		return this.refreshing;
	}

	private async requestRefresh(): Promise<void> {
		const response = await fetch(`${API_BASE_URL}/api/v1/auth/refresh-token/`, {
			method: 'POST',
			headers: withApiHeaders({ 'Content-Type': 'application/json' }),
			credentials: 'include',
			body: JSON.stringify({})
		});
		if (!response.ok) throw new HttpError(m['session.ended']({}), response.status);
	}

	// Logout - clear cookies on backend
	async logout(): Promise<void> {
		if (this.loggingOut) return;
		this.loggingOut = true;
		try {
			await fetch(`${API_BASE_URL}/api/v1/auth/logout/`, {
				method: 'POST',
				credentials: 'include'
			});
		} catch {
			// Ignore errors during logout
		}

		// Redirect to login
		if (typeof window !== 'undefined') {
			window.location.href = '/auth/login';
		}
	}

	// Check if user is authenticated (check if we can make an authenticated request)
	async checkAuth(): Promise<boolean> {
		try {
			const response = await this.authenticatedFetch(`${API_BASE_URL}/api/v1/user/profile/`);
			return response.ok;
		} catch {
			return false;
		}
	}

	// Get current user profile
	async getUserProfile(): Promise<UserProfile> {
		const response = await this.authenticatedFetch(`${API_BASE_URL}/api/v1/user/profile/`);

		if (!response.ok) {
			throw new Error('Failed to fetch user profile');
		}

		const data = await response.json();
		return data;
	}

	// Update current user profile
	async updateProfile(data: UpdateProfileRequest): Promise<UserProfile> {
		const response = await this.authenticatedFetch(`${API_BASE_URL}/api/v1/user/profile/`, {
			method: 'PATCH',
			headers: {
				'Content-Type': 'application/json'
			},
			body: JSON.stringify(data)
		});

		if (!response.ok) {
			const error = await response.json();
			throw new Error(error.message || 'Failed to update profile');
		}

		const result = await response.json();
		return result;
	}

	async changePassword(data: ChangePasswordRequest): Promise<void> {
		const response = await this.authenticatedFetch(`${API_BASE_URL}/api/v1/auth/change-password/`, {
			method: 'POST',
			headers: {
				'Content-Type': 'application/json'
			},
			body: JSON.stringify(data)
		});

		if (!response.ok) {
			const error = await response.json();
			throw new Error(error.message || 'Failed to change password');
		}
	}

	// Fetch wrapper with automatic token refresh
	async authenticatedFetch(url: string, options: RequestInit = {}): Promise<Response> {
		// Ensure credentials are included to send cookies
		const fetchOptions: RequestInit = {
			...options,
			headers: withApiHeaders(options.headers),
			credentials: 'include'
		};

		// First attempt with current cookies
		let response = await fetch(url, fetchOptions);

		if (response.status === 401) {
			try {
				await this.refreshAccessToken();
			} catch (error) {
				// A rejected session asks the user to sign in again; a network or server error (e.g. mid-deploy) is just thrown.
				if (error instanceof HttpError && error.status < 500) session.ended = true;
				throw error;
			}
			response = await fetch(url, fetchOptions);
		}

		return response;
	}
}

export const authService = new AuthService();
