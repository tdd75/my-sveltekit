import { describe, expect, it } from 'vitest';
import { setSignupDraft, takeSignupDraft } from '#lib/stores/signup-draft.js';

describe('signup draft', () => {
	it('is read once', () => {
		setSignupDraft({ email: 'a@b.c', password: 'secret' });
		expect(takeSignupDraft()).toEqual({ email: 'a@b.c', password: 'secret' });
		expect(takeSignupDraft()).toBeNull();
	});
});
