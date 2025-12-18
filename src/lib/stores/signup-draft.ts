// Carries login details to the register form in memory, never through the URL.
let draft: { email: string; password: string } | null = null;

export function setSignupDraft(value: { email: string; password: string }) {
	draft = value;
}

export function takeSignupDraft() {
	const value = draft;
	draft = null;
	return value;
}
