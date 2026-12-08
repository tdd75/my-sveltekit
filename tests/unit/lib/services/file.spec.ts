import { afterEach, describe, expect, it, vi } from 'vitest';
import { fileService, folderService } from '#lib/services/file.js';

vi.mock('#lib/paraglide/runtime.js', () => ({
	getLocale: () => 'en'
}));

class FakeSocket {
	static last: FakeSocket;
	onmessage: ((event: { data: string }) => void) | null = null;
	closed = false;
	constructor(public url: string) {
		FakeSocket.last = this;
	}
	close() {
		this.closed = true;
	}
	emit(data: unknown) {
		this.onmessage?.({ data: JSON.stringify(data) });
	}
}

// These tests replace global fetch and WebSocket.
describe('fileService', { concurrent: false }, () => {
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it('starts a zip of the selected files and returns the task id and name', async () => {
		const fetchMock = vi
			.fn<typeof fetch>()
			.mockResolvedValue(
				new Response(JSON.stringify({ task_id: 'abc', name: 'Music.zip' }), { status: 202 })
			);
		vi.stubGlobal('fetch', fetchMock);

		expect(await fileService.exportZip([1, 2])).toEqual({ task_id: 'abc', name: 'Music.zip' });
		expect(fetchMock.mock.calls[0][1]?.body).toBe(JSON.stringify({ ids: [1, 2], folder_ids: [] }));
	});

	it('restores several task statuses in one request', async () => {
		const item = { task_id: 'a', percent: 100, status: 'completed', message: '', result: null };
		const fetchMock = vi
			.fn<typeof fetch>()
			.mockResolvedValue(new Response(JSON.stringify({ items: [item] }), { status: 200 }));
		vi.stubGlobal('fetch', fetchMock);

		expect(await fileService.taskStatuses(['a', 'b'])).toEqual([item]);
		expect(String(fetchMock.mock.calls[0][0])).toContain('/api/v1/task/?ids=a%2Cb');
	});

	it('deletes an export and ignores one that is already gone', async () => {
		const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 404 }));
		vi.stubGlobal('fetch', fetchMock);

		await fileService.deleteExport('abc');
		expect(String(fetchMock.mock.calls[0][0])).toContain('/api/v1/file/export/abc/');
		expect(fetchMock.mock.calls[0][1]?.method).toBe('DELETE');
	});

	it('lists files in the chosen order', async () => {
		const fetchMock = vi
			.fn<typeof fetch>()
			.mockImplementation(async () => Response.json({ items: [], count: 0 }));
		vi.stubGlobal('fetch', fetchMock);

		await fileService.list(1, 20, '-size');
		expect(String(fetchMock.mock.calls[0][0])).toContain('order_by=-size');
		expect(String(fetchMock.mock.calls[0][0])).not.toContain('name=');

		await fileService.list(2, 20, 'name', ' báo cáo ');
		expect(String(fetchMock.mock.calls[1][0])).toContain('page=2');
		expect(new URL(String(fetchMock.mock.calls[1][0]), 'http://x').searchParams.get('name')).toBe(
			'báo cáo'
		);
	});

	it('shares a file and builds its public link', async () => {
		vi.stubGlobal(
			'fetch',
			vi
				.fn<typeof fetch>()
				.mockResolvedValue(new Response(JSON.stringify({ share_token: 'tok' }), { status: 200 }))
		);
		vi.stubGlobal('window', { location: { origin: 'https://example.com' } });

		const token = await fileService.share(3);
		expect(fileService.shareUrl(token)).toBe('https://example.com/api/v1/share/tok/');
	});

	it('streams task progress until the task finishes', () => {
		vi.stubGlobal('WebSocket', FakeSocket);
		vi.stubGlobal('window', { location: { origin: 'http://localhost' } });
		const onProgress = vi.fn();

		fileService.watchTask('abc', onProgress);
		const socket = FakeSocket.last;
		socket.emit({ event_type: 'task_progress', data: { percent: 50, status: 'running' } });
		socket.emit({ event_type: 'task_progress', data: { percent: 100, status: 'completed' } });

		expect(socket.url).toBe('ws://localhost/ws/v1/task/abc/');
		expect(onProgress).toHaveBeenCalledTimes(2);
		expect(socket.closed).toBe(true);
	});

	it('moves items and lists a folder', async () => {
		const fetchMock = vi
			.fn<typeof fetch>()
			.mockImplementation(async () => Response.json({ items: [], count: 0 }));
		vi.stubGlobal('fetch', fetchMock);

		await fileService.move([1], [2], null);
		await fileService.list(1, 20, 'name', '', 7);
		await folderService.list(7);

		const [move, files, folders] = fetchMock.mock.calls;
		expect(String(move[0])).toContain('/api/v1/file/move/');
		expect(move[1]?.body).toBe(JSON.stringify({ file_ids: [1], folder_ids: [2], target_id: null }));
		expect(String(files[0])).toContain('folder_id=7');
		expect(String(folders[0])).toContain('/api/v1/folder/?parent_id=7');
	});

	it('asks which names already exist in a folder', async () => {
		const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ names: ['a.txt'] }));
		vi.stubGlobal('fetch', fetchMock);

		expect(await fileService.conflicts(3, ['a.txt', 'b.txt'])).toEqual(['a.txt']);
		expect(String(fetchMock.mock.calls[0][0])).toContain('/api/v1/file/conflicts/');
		expect(fetchMock.mock.calls[0][1]?.body).toBe(
			JSON.stringify({ folder_id: 3, names: ['a.txt', 'b.txt'] })
		);
	});
});
