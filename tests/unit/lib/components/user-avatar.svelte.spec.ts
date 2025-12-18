import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { UserAvatar } from '#lib/components/app/user-avatar/index.js';
import type { UserProfile } from '#lib/services/auth.js';

const profile = {
	id: 1,
	email: 'jane@example.com',
	first_name: 'Jane',
	last_name: 'Doe',
	avatar: null
} as UserProfile;

describe('UserAvatar', () => {
	it('renders initials without an avatar', async () => {
		const screen = await render(UserAvatar, { profile });
		await expect.element(screen.getByText('JD')).toBeInTheDocument();
	});

	it('renders the avatar image when set', async () => {
		const avatar = 'data:image/gif;base64,R0lGODlhAQABAAAAACw=';
		const { container } = await render(UserAvatar, { profile: { ...profile, avatar } });
		expect(container.querySelector('img')?.getAttribute('src')).toBe(avatar);
	});
});
