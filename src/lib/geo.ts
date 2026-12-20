import { TAMBONS } from './tambons';

export const MAP_CENTER: [number, number] = [19.9, 100.0];

// Approximate district centres (seat of the district). Used only to pick the nearest district
// for a visitor and to place river stations that publish a district but no coordinates.
export const DISTRICTS: Record<string, [number, number]> = {
  'เมืองเชียงราย': [19.9105, 99.8406],
  'เวียงชัย': [19.88, 99.92],
  'เชียงของ': [20.27, 100.41],
  'เทิง': [19.69, 100.19],
  'พาน': [19.56, 99.73],
  'ป่าแดด': [19.45, 99.8],
  'แม่จัน': [20.15, 99.85],
  'เชียงแสน': [20.27, 100.08],
  'แม่สาย': [20.43, 99.88],
  'แม่สรวย': [19.6562, 99.5413],
  'เวียงป่าเป้า': [19.34, 99.51],
  'พญาเม็งราย': [19.78, 100.05],
  'เวียงแก่น': [20.01, 100.53],
  'ขุนตาล': [19.83, 100.25],
  'แม่ฟ้าหลวง': [20.16, 99.66],
  'แม่ลาว': [19.65, 99.78],
  'เวียงเชียงรุ้ง': [19.76, 99.93],
  'ดอยหลวง': [19.98, 99.7],
};

// Chiang Mai districts that appear in Chiang Rai river reports
export const EXTRA_PLACES: Record<string, [number, number]> = { 'แม่อาย': [20.06, 99.37] };

// Bounding box of Chiang Rai province with a margin for stations just across the border
export const PROVINCE_BBOX = { west: 99.0, south: 19.0, east: 100.8, north: 20.6 };

export function inProvince(lat: number, lng: number) {
  const b = PROVINCE_BBOX;
  return lat >= b.south && lat <= b.north && lng >= b.west && lng <= b.east;
}

export function nearestDistrict(lat: number, lng: number): { name: string; distanceKm: number } {
  let best = { name: 'เมืองเชียงราย', distanceKm: Infinity };
  for (const [name, c] of Object.entries(DISTRICTS)) {
    const d = distanceKm([lat, lng], c);
    if (d < best.distanceKm) best = { name, distanceKm: d };
  }
  return best;
}

export function distanceKm(a: [number, number], b: [number, number]) {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b[0] - a[0]);
  const dLng = toRad(b[1] - a[1]);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a[0])) * Math.cos(toRad(b[0])) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export const DISTRICT_NAMES = Object.keys(TAMBONS);

export const tambonsOf = (district: string) => Object.keys(TAMBONS[district] ?? {});

export const isTambon = (district: string, tambon: string) =>
  Object.prototype.hasOwnProperty.call(TAMBONS[district] ?? {}, tambon);

// Tambon centroids are the only boundary data we have, so points farther than this from every
// centroid (Myanmar, Laos, neighbouring provinces) are treated as outside the province.
const MAX_TAMBON_KM = 15;

export function nearestTambon(lat: number, lng: number): { district: string; tambon: string } | null {
  let best: { district: string; tambon: string } | null = null;
  let bestD = MAX_TAMBON_KM;
  for (const [district, tambons] of Object.entries(TAMBONS)) {
    for (const [tambon, c] of Object.entries(tambons)) {
      const d = distanceKm([lat, lng], c);
      if (d < bestD) {
        best = { district, tambon };
        bestD = d;
      }
    }
  }
  return best;
}
