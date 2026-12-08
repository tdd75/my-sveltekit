import { afterEach, describe, expect, it, vi } from 'vitest';
import { API_BASE_URL } from '#lib/services/api-url.js';
import { uploadService } from '#lib/services/upload.js';

vi.mock('#lib/paraglide/runtime.js', () => ({
	getLocale: () => 'en'
}));

function jsonResponse(body: unknown, init: ResponseInit = {}) {
	return new Response(JSON.stringify(body), {
		headers: { 'Content-Type': 'application/json' },
		...init
	});
}

// These tests replace global fetch.
describe('uploadService', { concurrent: false }, () => {
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it('presigns, uploads the file to storage and returns the upload id', async () => {
		const fetchMock = vi
			.fn<typeof fetch>()
			.mockResolvedValueOnce(
				jsonResponse({
					upload_id: 7,
					method: 'PUT',
					upload_url: 'https://bucket.example.com/avatar/1/a.png?sig=1',
					headers: { 'content-type': 'image/png' },
					expires_in: 600
				})
			)
			.mockResolvedValueOnce(new Response(null, { status: 200 }));
		vi.stubGlobal('fetch', fetchMock);
		const file = new File(['image'], 'a.png', { type: 'image/png' });

		const uploadId = await uploadService.uploadFile(file, 'avatar');

		expect(uploadId).toBe(7);
		const [presignUrl, presignInit] = fetchMock.mock.calls[0];
		expect(presignUrl).toBe(`${API_BASE_URL}/api/v1/upload/presign/`);
		expect(JSON.parse(presignInit?.body as string)).toEqual({
			kind: 'avatar',
			content_type: 'image/png',
			size: 5,
			file_name: 'a.png'
		});
		expect(fetchMock).toHaveBeenLastCalledWith('https://bucket.example.com/avatar/1/a.png?sig=1', {
			method: 'PUT',
			headers: { 'content-type': 'image/png' },
			body: file
		});
	});

	it('throws the API error message when presigning fails', async () => {
		vi.stubGlobal(
			'fetch',
			vi
				.fn<typeof fetch>()
				.mockResolvedValue(
					jsonResponse({ message: 'This file type is not allowed' }, { status: 400 })
				)
		);
		const file = new File(['text'], 'a.txt', { type: 'text/plain' });

		await expect(uploadService.uploadFile(file, 'avatar')).rejects.toThrow(
			'This file type is not allowed'
		);
	});

	it('drops the pending upload when sending the file fails', async () => {
		const fetchMock = vi
			.fn<typeof fetch>()
			.mockResolvedValueOnce(
				jsonResponse({
					upload_id: 7,
					method: 'PUT',
					upload_url: 'https://bucket.example.com/file/1/a.bin',
					headers: {},
					expires_in: 600
				})
			)
			.mockResolvedValueOnce(new Response(null, { status: 500 }))
			.mockResolvedValue(new Response(null, { status: 204 }));
		vi.stubGlobal('fetch', fetchMock);
		const file = new File(['data'], 'a.bin');

		await expect(uploadService.uploadFile(file, 'file')).rejects.toThrow();

		await vi.waitFor(() =>
			expect(fetchMock.mock.calls.some(([url]) => url === `${API_BASE_URL}/api/v1/upload/7/`)).toBe(
				true
			)
		);
	});
});
