'use client';
// The page scrolls the window on computers, but inside <body> on phones (see
// globals.css: "phones: the page scrolls inside body"), so Safari's toolbar never
// shrinks and grows under the bottom bar. Scroll the page only through these.
export const pageScroller = (): Element =>
  getComputedStyle(document.body).overflowY === 'auto' ? document.body : (document.scrollingElement ?? document.documentElement);
export const scrollPageTo = (o: ScrollToOptions) => pageScroller().scrollTo(o);
export const scrollPageBy = (o: ScrollToOptions) => pageScroller().scrollBy(o);
