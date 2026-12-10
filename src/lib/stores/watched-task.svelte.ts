import { fileService, type TaskProgress } from '#lib/services/file.js';

/** A background task followed over WebSocket, remembered so a reload picks it back up. */
export class WatchedTask {
	progress = $state<TaskProgress | null>(null);
	cancelling = $state(false);
	private stop: (() => void) | null = null;

	constructor(private storageKey: string) {}

	get running() {
		return this.progress?.status === 'running';
	}

	async start(begin: () => Promise<string>) {
		const taskId = await begin();
		localStorage.setItem(this.storageKey, taskId);
		this.watch(taskId);
	}

	async cancel() {
		if (!this.progress || !this.running) return;
		this.cancelling = true;
		try {
			await fileService.cancelTask(this.progress.task_id);
		} catch {
			this.cancelling = false;
		}
	}

	resume() {
		const taskId = localStorage.getItem(this.storageKey);
		if (taskId && !this.stop) this.watch(taskId);
	}

	private watch(taskId: string) {
		this.stop?.();
		this.progress = { task_id: taskId, percent: 0, status: 'running', message: '', result: null };
		this.stop = fileService.watchTask(taskId, (progress) => {
			this.progress = progress;
			if (progress.status === 'running') return;
			this.cancelling = false;
			localStorage.removeItem(this.storageKey);
			this.stop = null;
		});
	}
}
