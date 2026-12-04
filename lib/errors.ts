// What to show when something failed: the error's own message (our API routes and lib
// functions throw Hebrew messages meant for the visitor), else a general fallback.
export const errorText = (e: unknown, fallback = 'משהו השתבש. נסו שוב.') =>
  (e instanceof Error ? e.message : fallback);
