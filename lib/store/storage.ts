// Small helpers for this browser's saved values (localStorage, keys start with "4rent:").
// Every call survives private mode, where storage throws.

/** A saved value, or `fallback` when there is none (or storage is blocked). */
export const read = <T,>(k: string, fallback: T): T => {
  try { const v = localStorage.getItem('4rent:' + k); return v ? (JSON.parse(v) as T) : fallback; } catch { return fallback; }
};

/** Saves a value as JSON. */
export const write = (k: string, v: unknown) => {
  try { localStorage.setItem('4rent:' + k, JSON.stringify(v)); } catch { /* private mode */ }
};
