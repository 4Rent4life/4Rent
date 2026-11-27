export function scrollToItems() {
  const reduced = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  // wait one frame so the filtered results are on screen first
  requestAnimationFrame(() => document.getElementById('items')?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' }));
}
