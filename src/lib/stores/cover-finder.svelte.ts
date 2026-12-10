import { WatchedTask } from './watched-task.svelte.js';

/** The running cover search, so leaving the music page doesn't lose track. */
export const coverFinder = new WatchedTask('cover-find-task');
