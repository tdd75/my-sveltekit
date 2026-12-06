export type SettingsSection = 'profile' | 'security' | 'appearance';

/** Opens settings over the current page instead of navigating away. */
export const settingsDialog = $state<{ open: boolean; section: SettingsSection }>({
	open: false,
	section: 'profile'
});

export function openSettings(section: SettingsSection = 'profile') {
	settingsDialog.section = section;
	settingsDialog.open = true;
}
