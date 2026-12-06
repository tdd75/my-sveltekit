/** Opens the profile over the current page instead of navigating away. */
export const profileDialog = $state({ open: false });

export function openProfile() {
	profileDialog.open = true;
}
