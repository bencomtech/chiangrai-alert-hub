export const MAP_CENTER: [number, number] = [19.6562, 99.5413];

export const SUBDISTRICTS: Record<string, [number, number]> = {
  'วาวี': [19.8142, 99.5125],
  'แม่สรวย': [19.658, 99.5205],
  'ศรีถ้อย': [19.605, 99.568],
  'ท่าก๊อ': [19.552, 99.505],
};

// Bounding box of Mae Suai district, used to filter external feeds
export const DISTRICT_BBOX = { west: 99.3, south: 19.4, east: 99.8, north: 19.95 };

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
  'แม่สรวย': MAP_CENTER,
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
  let best = { name: 'แม่สรวย', distanceKm: Infinity };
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

export function nearestSubdistrict(lat: number, lng: number): string {
  let best = Object.keys(SUBDISTRICTS)[0];
  let bestD = Infinity;
  for (const [name, c] of Object.entries(SUBDISTRICTS)) {
    const d = distanceKm([lat, lng], c);
    if (d < bestD) {
      best = name;
      bestD = d;
    }
  }
  return best;
}

export function inDistrict(lat: number, lng: number) {
  const b = DISTRICT_BBOX;
  return lat >= b.south && lat <= b.north && lng >= b.west && lng <= b.east;
}
