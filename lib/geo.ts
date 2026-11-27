export type LatLon = [number, number];

export function km(a: LatLon, b: LatLon) {
  const R = 6371, r = (x: number) => (x * Math.PI) / 180;
  const dLa = r(b[0] - a[0]), dLo = r(b[1] - a[1]);
  const h = Math.sin(dLa / 2) ** 2 + Math.cos(r(a[0])) * Math.cos(r(b[0])) * Math.sin(dLo / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export const kmText = (d: number) =>
  d < 1 ? `${Math.round((d * 1000) / 50) * 50} מ׳` : `${d < 10 ? d.toFixed(1) : Math.round(d)} ק״מ`;

export const inIsrael = ([la, lo]: LatLon) => la > 29.4 && la < 33.4 && lo > 34.2 && lo < 35.9;
