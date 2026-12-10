import { describe, expect, it, vi } from 'vitest';

const track = {
	id: 1,
	name: 'a.mp3',
	content_type: 'audio/mpeg',
	size: 1,
	created_at: '',
	preview_url: 'https://example.test/a.mp3'
};
const server = vi.hoisted(() => ({
	state: {
		queue: [] as unknown[],
		current: 0,
		position: 0,
		shuffle: false,
		repeat: 'off',
		updated_at: null
	}
}));
const service = vi.hoisted(() => ({
	get: vi.fn(async () => structuredClone(server.state)),
	play: vi.fn(),
	save: vi.fn(async () => {})
}));
vi.mock('#lib/services/player.js', () => ({ playerService: service }));
vi.mock('#lib/services/file.js', () => ({ fileService: {} }));

const { player } = await import('#lib/stores/player.svelte.js');

async function reset() {
	vi.clearAllMocks();
	service.get.mockImplementation(async () => structuredClone(server.state));
	service.save.mockImplementation(async () => {});
	server.state = { ...server.state, queue: [track], shuffle: false, repeat: 'off' };
	player.stopMusic();
	await player.restore();
}

// One test, because both steps share the app-wide player.
describe('player settings', () => {
	it('never loses a shuffle or repeat change to the server copy', async () => {
		// Repeat changed while the shuffled queue is still being built gets saved afterwards.
		await reset();
		let finish!: () => void;
		service.play.mockImplementationOnce(
			() =>
				new Promise((resolve) => {
					finish = () => resolve({ ...server.state, queue: [track], shuffle: true });
				})
		);
		player.toggleShuffle();
		player.cycleRepeat();
		finish();
		await vi.waitFor(() =>
			expect(service.save).toHaveBeenCalledWith(
				expect.objectContaining({ shuffle: true, repeat: 'all' }),
				false
			)
		);

		// Coming back to the page keeps a change not saved yet instead of taking the server state.
		await reset();
		player.cycleRepeat();
		await player.refresh();
		expect(player.repeat).toBe('all');
		expect(service.get).toHaveBeenCalledTimes(1);
		expect(service.save).toHaveBeenCalledWith(expect.objectContaining({ repeat: 'all' }), false);
	});
});
