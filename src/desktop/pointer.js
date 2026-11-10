const root = document.documentElement;

export function dragPointer(target, downEvent, { onMove, onEnd }) {
  downEvent.preventDefault();
  target.setPointerCapture(downEvent.pointerId);
  root.classList.add('is-dragging');

  const move = (event) => onMove(event.clientX - downEvent.clientX, event.clientY - downEvent.clientY, event);
  const end = (event) => {
    root.classList.remove('is-dragging');
    target.removeEventListener('pointermove', move);
    target.removeEventListener('pointerup', end);
    target.removeEventListener('pointercancel', end);
    onEnd?.(event);
  };

  target.addEventListener('pointermove', move);
  target.addEventListener('pointerup', end);
  target.addEventListener('pointercancel', end);
}
