/**
 * The phone's own text size (Android font size, the browser's text scaling) enlarges every letter on top of the
 * page's larger base size for phones; above about 110 % lists, buttons and the report overflowed. The page
 * measures how much larger a letter really is and, beyond 110 %, lowers its own base size by the rest — the
 * text stays larger than usual, the layout keeps fitting. (The Android app holds its enlargement at 110 % too.)
 */
export function fitTextScale(max = 1.1): void {
  const probe = document.createElement('span');
  probe.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none;font-size:100px;line-height:1';
  probe.textContent = 'x';
  document.body.appendChild(probe);
  const ratio = parseFloat(getComputedStyle(probe).fontSize) / 100 || 1;
  probe.remove();
  const root = document.documentElement;
  if (ratio > max) root.style.setProperty('--gp-base', `${((118.75 * max) / ratio).toFixed(2)}%`);
  else root.style.removeProperty('--gp-base');
}

export function watchTextScale(): void {
  fitTextScale();
  window.addEventListener('load', () => fitTextScale());
  window.addEventListener('resize', () => fitTextScale());
  document.addEventListener('visibilitychange', () => { if (!document.hidden) fitTextScale(); });
  setTimeout(() => fitTextScale(), 1500);
}
