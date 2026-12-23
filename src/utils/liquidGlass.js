/**
 * Lightweight, zero-re-render pointer sheen handlers for Apple-style Liquid Glass surfaces.
 * Updates CSS custom properties directly on the hovered glass element.
 */

export function handleLiquidPointerMove(event) {
  if (event.pointerType === 'touch') return;
  const el = event.currentTarget;
  if (!el) return;
  const rect = el.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) return;

  const x = ((event.clientX - rect.left) / rect.width) * 100;
  const y = ((event.clientY - rect.top) / rect.height) * 100;

  el.style.setProperty('--lg-x', `${x.toFixed(1)}%`);
  el.style.setProperty('--lg-y', `${y.toFixed(1)}%`);
  el.style.setProperty('--lg-hover', '1');
}

export function handleLiquidPointerLeave(event) {
  const el = event.currentTarget;
  if (!el) return;
  el.style.setProperty('--lg-hover', '0');
}
