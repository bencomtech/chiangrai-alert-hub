import { getDocumentProxy } from 'unpdf';

const PCD_BASE = 'https://epo01.pcd.go.th/';
const LISTING = `${PCD_BASE}th/information/more/358/page/`;
const MAX_PDF_BYTES = 15 * 1024 * 1024;

const RIVER_BY_PREFIX: Record<string, string> = {
  KK: 'แม่น้ำกก',
  FA: 'แม่น้ำฝาง',
  KO: 'แม่น้ำกรณ์',
  LA: 'แม่น้ำลาว',
  SU: 'แม่น้ำสรวย',
  SA: 'แม่น้ำสาย',
  RU: 'แม่น้ำรวก',
  NK: 'แม่น้ำโขง',
};

// Not listed in the report's station table (the station predates it)
const LOCATION_FALLBACK: Record<string, string> = { SU01: 'ต.แม่สรวย อ.แม่สรวย จ.เชียงราย' };

const THAI_MONTHS = [
  'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
  'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม',
];

export interface ArsenicResult {
  stationId: string;
  round: number;
  river: string;
  location: string;
  month: string; // YYYY-MM
  value: string | null; // null = not sampled
}

const VALUE = /^(<\d+(\.\d+)?|\d+(\.\d+)?|-)$/;

function parseLocations(lines: string[]) {
  const out = new Map<string, string>();
  for (const l of lines) {
    if (l.includes('หมายเหตุ')) break;
    const m = l.match(/\b([A-Z]{2}\d{2})\**\s{2,}(\S.*)$/);
    if (m) out.set(m[1], m[2].trim());
  }
  return out;
}

// Pure parser for `pdftotext -layout` output. Rows whose value count does not match the round
// header are dropped rather than guessed, since a shifted column would misreport a result.
export function parseArsenicReport(text: string) {
  const lines = text.split('\n');
  const locations = parseLocations(lines.slice(0, 80));
  const dateMatch = text.match(/ข้อมูล ณ วันที่\s*(\d{1,2})\s*(\S+)\s*(\d{4})/);
  const monthIdx = dateMatch ? THAI_MONTHS.indexOf(dateMatch[2]) : -1;
  const reportDate =
    dateMatch && monthIdx >= 0
      ? `${Number(dateMatch[3]) - 543}-${String(monthIdx + 1).padStart(2, '0')}-${dateMatch[1].padStart(2, '0')}`
      : null;

  const rounds: ArsenicResult[] = [];
  for (let i = 0; i < lines.length; i++) {
    const title = lines[i].match(/ตารางที่\s*\d+\s*แสดงผลการตรวจวัดค่าสารหนู.*ปี\s*(\d{4})/);
    if (!title) continue;
    const year = Number(title[1]) - 543;
    let roundNums: number[] = [];
    let startsInJanuary = false;
    for (let j = i + 1; j < lines.length && !lines[j].includes('หมายเหตุ'); j++) {
      const line = lines[j];
      const nums = line.match(/^\s*(?:แม่น้ำ\s+สถานี\s+)?(\d+(?:\s+\d+)+)\s*$/);
      if (nums) {
        roundNums = nums[1].split(/\s+/).map(Number);
        continue;
      }
      if (roundNums.length && !startsInJanuary && /^\s*ม\.ค\./.test(line)) startsInJanuary = true;
      const row = line.match(/\b([A-Z]{2}\d{2})\s+(.+)$/);
      if (!row || !roundNums.length || !startsInJanuary) continue;
      const tokens = row[2].trim().split(/\s+/);
      if (tokens.length !== roundNums.length || !tokens.every((t) => VALUE.test(t))) continue;
      const id = row[1];
      tokens.forEach((t, k) => {
        const month = roundNums[k] - roundNums[0] + 1;
        if (month < 1 || month > 12) return;
        rounds.push({
          stationId: id,
          round: roundNums[k],
          river: RIVER_BY_PREFIX[id.slice(0, 2)] ?? id.slice(0, 2),
          location: locations.get(id) ?? LOCATION_FALLBACK[id] ?? '',
          month: `${year}-${String(month).padStart(2, '0')}`,
          value: t === '-' ? null : t,
        });
      });
    }
  }
  return { rounds, reportDate };
}

// Rebuilds visual lines from positioned text items (a pure-JS stand-in for `pdftotext -layout`)
async function pdfToText(pdf: Buffer): Promise<string> {
  const doc = await getDocumentProxy(new Uint8Array(pdf));
  const out: string[] = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const content = await (await doc.getPage(n)).getTextContent();
    const rows: { y: number; items: { x: number; text: string }[] }[] = [];
    for (const it of content.items) {
      if (!('str' in it) || !it.str.trim()) continue;
      const x = it.transform[4];
      const y = it.transform[5];
      const row = rows.find((r) => Math.abs(r.y - y) < 3);
      if (row) row.items.push({ x, text: it.str });
      else rows.push({ y, items: [{ x, text: it.str }] });
    }
    rows.sort((p, q) => q.y - p.y);
    for (const r of rows) {
      r.items.sort((p, q) => p.x - q.x);
      out.push(r.items.map((i) => i.text.trim()).join('  '));
    }
  }
  return out.join('\n');
}

async function get(url: string, ms: number) {
  const res = await fetch(url, { signal: AbortSignal.timeout(ms), cache: 'no-store' });
  if (!res.ok) throw new Error(`${url.slice(0, 80)} -> HTTP ${res.status}`);
  return res;
}

// The listing is newest first; try the newest report PDFs until one parses.
export async function fetchLatestPcdReport() {
  const html = await (await get(LISTING, 20_000)).text();
  const links = [
    ...new Set(
      [...html.matchAll(/href="([^"]*download[^"]*)"/g)]
        .map((m) => m[1].replace(/&amp;/g, '&'))
        .filter((h) => h.includes('รายงานผลคุณภาพน้ำผิวดิน')),
    ),
  ].slice(0, 3);
  if (!links.length) throw new Error('PCD listing: no water-quality report links (page changed?)');

  let lastError = 'no report parsed';
  for (const href of links) {
    try {
      const url = new URL(href, PCD_BASE);
      if (url.hostname !== 'epo01.pcd.go.th') continue;
      const res = await get(url.toString(), 60_000);
      const pdf = Buffer.from(await res.arrayBuffer());
      if (pdf.length > MAX_PDF_BYTES || pdf.subarray(0, 4).toString() !== '%PDF') {
        throw new Error('unexpected download');
      }
      const parsed = parseArsenicReport(await pdfToText(pdf));
      if (parsed.rounds.length) return parsed;
    } catch (e) {
      lastError = e instanceof Error ? e.message : String(e);
    }
  }
  throw new Error(`PCD report: ${lastError}`);
}
