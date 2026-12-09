// Sizes of an uploaded listing photo. A new upload is saved three times: the full photo (max 1600 px,
// named `<name>.v.jpg`; the `.v` marks that the smaller ones exist) plus `<name>.v480.jpg` and
// `<name>.v960.jpg`. Cards, thumbnails and lists ask for the smallest size that is still sharp
// (phones download ~35 KB instead of 300+ KB). Photos uploaded before this have no marker and
// are shown as they are, so nothing changes for them.
export const PHOTO_MARK = '.v.jpg';
export const PHOTO_SIZES = [480, 960] as const;

/** The file that fits `w` CSS-pixel-wide slots best (w is the pixel width asked for, 2x included). */
export function sizedPhoto(urlOrPath: string, w: number): string {
  if (!urlOrPath.endsWith(PHOTO_MARK)) return urlOrPath;
  const size = PHOTO_SIZES.find(s => w <= s);
  return size ? `${urlOrPath.slice(0, -PHOTO_MARK.length)}.v${size}.jpg` : urlOrPath;
}

/** Storage paths of the smaller files that go with a full photo (empty for old, unmarked photos). */
export function photoVariantPaths(path: string): string[] {
  return path.endsWith(PHOTO_MARK) ? PHOTO_SIZES.map(s => sizedPhoto(path, s)) : [];
}
