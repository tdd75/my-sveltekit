export type Axis = 'x' | 'y';

export interface SwipeOptions {
	/** Only follow drags along this axis, leaving the other to outer handlers or scrolling. */
	axis?: Axis;
	onMove?: (dx: number, dy: number, axis: Axis) => void;
	onEnd?: (dx: number, dy: number, axis: Axis, velocity: number) => void;
}

/** Whether a drag went far or fast enough to count: 1 forward, -1 backward, 0 not at all. */
export function swipeDirection(distance: number, velocity: number, threshold = 80) {
	if (distance > threshold || velocity > 0.5) return 1;
	if (distance < -threshold || velocity < -0.5) return -1;
	return 0;
}

/**
 * Tracks one-finger drags and reports them along the axis they started on.
 * Taps still click; a drag swallows the click that follows it.
 */
export function swipe(node: HTMLElement, options: SwipeOptions) {
	let start: { x: number; y: number; time: number; id: number } | null = null;
	let axis: Axis | null = null;

	function stopClick(event: Event) {
		event.stopPropagation();
		event.preventDefault();
	}

	function down(event: PointerEvent) {
		if (event.button !== 0 || (event.target as HTMLElement).closest('input')) return;
		start = { x: event.clientX, y: event.clientY, time: event.timeStamp, id: event.pointerId };
		axis = null;
	}

	function move(event: PointerEvent) {
		if (!start || event.pointerId !== start.id) return;
		const dx = event.clientX - start.x;
		const dy = event.clientY - start.y;
		if (!axis) {
			if (Math.hypot(dx, dy) < 10) return;
			axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
			if (options.axis && axis !== options.axis) {
				start = null;
				axis = null;
				return;
			}
			node.setPointerCapture(event.pointerId);
		}
		options.onMove?.(dx, dy, axis);
	}

	function up(event: PointerEvent) {
		if (!start || event.pointerId !== start.id) return;
		if (axis) {
			const dx = event.clientX - start.x;
			const dy = event.clientY - start.y;
			const elapsed = Math.max(1, event.timeStamp - start.time);
			const cancelled = event.type === 'pointercancel';
			options.onEnd?.(
				cancelled ? 0 : dx,
				cancelled ? 0 : dy,
				axis,
				cancelled ? 0 : (axis === 'x' ? dx : dy) / elapsed
			);
			node.addEventListener('click', stopClick, { capture: true, once: true });
			setTimeout(() => node.removeEventListener('click', stopClick, { capture: true }));
		}
		start = null;
		axis = null;
	}

	node.addEventListener('pointerdown', down);
	node.addEventListener('pointermove', move);
	node.addEventListener('pointerup', up);
	node.addEventListener('pointercancel', up);
	return {
		update(next: SwipeOptions) {
			options = next;
		},
		destroy() {
			node.removeEventListener('pointerdown', down);
			node.removeEventListener('pointermove', move);
			node.removeEventListener('pointerup', up);
			node.removeEventListener('pointercancel', up);
		}
	};
}
