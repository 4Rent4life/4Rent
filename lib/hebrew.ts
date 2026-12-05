// Hebrew wording helpers: counts that read naturally ("פריט אחד", not "1 פריטים").

/** "פריט אחד" / "3 פריטים" */
export const itemsText = (n: number) => (n === 1 ? 'פריט אחד' : `${n} פריטים`);
