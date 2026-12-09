// What to show when something failed: the error's own message (our API routes and lib
// functions throw Hebrew messages meant for the visitor), else a general fallback.
export const errorText = (e: unknown, fallback = 'משהו השתבש אצלנו. בדקו את החיבור ונסו שוב בעוד רגע.') =>
  // two older database messages still say "דמי התפעול"; the site says "דמי השריון"
  (e instanceof Error ? e.message.replaceAll('דמי התפעול', 'דמי השריון') : fallback);
