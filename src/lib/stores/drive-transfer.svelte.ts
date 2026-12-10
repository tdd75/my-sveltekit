import { WatchedTask } from './watched-task.svelte.js';

/** The running Drive transfer, kept outside the settings dialog so closing it doesn't lose track. */
export const driveTransfer = new WatchedTask('drive-transfer-task');
