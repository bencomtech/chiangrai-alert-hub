# Chiang Rai Alert Hub (MVP Spec, เดิมเริ่มจากนำร่อง อ.แม่สรวย ปัจจุบันครอบคลุมทั้งจังหวัด)

## 1. Purpose & Context
- **Target Area:** อำเภอแม่สรวย จ.เชียงราย (โฟกัสบริบทจริง: ต.วาวี/ดอยช้าง, ต.แม่สรวย/เขื่อนแม่สรวย, ต.ศรีถ้อย, ต.ท่าก๊อ)
- **Primary Goal:** สร้าง Interactive Demo ที่ดูเหมือนระบบจริง (ไม่ใช้ HTML ดิบ/กล่องโล่งๆ) เพื่อเปิดบน iPad/มือถือให้เพื่อนสายปกครองและท้องถิ่นกดดูจริง ก่อนขยายผลระดับจังหวัด (อบจ. เชียงราย)
- **Core Modules (MVP):**
  1. ฝุ่น PM2.5 & จุดความร้อน (Hotspot) แบบ Geofencing รายตำบล/หมู่บ้าน
  2. น้ำหลาก & คุณภาพน้ำ/สารหนู (แบบไฟจราจร เขียว/เหลือง/แดง)
  3. ลูปสั่งการหน้างาน (รับงาน -> ถ่ายรูปปิดงาน -> อัปเดต War Room ทันที)

## 2. Recommended Tech Stack (Aligned with Current Workflow)
- **Frontend:** Next.js (App Router), TypeScript, Tailwind CSS, Lucide React
- **Map:** `leaflet` + `react-leaflet` (โหลดแบบ dynamic `ssr: false`, ซูมเริ่มต้น `[19.6562, 99.5413]`)
- **State Management:** Zustand หรือ React Context (เชื่อม 3 หน้าให้เห็นผลพร้อมกันแบบ Real-time Demo)
- **Fonts:** `IBM Plex Sans Thai` หรือ `Prompt` ผ่าน `next/font/google`
- **Backend (Phase 2):** Golang REST API (ดึง NASA FIRMS, Air4Thai/DustBoy, ThaiWater + LINE Messaging API / LIFF)

## 3. UI/UX & Design Standards
- โทนสะอาด น่าเชื่อถือ (Slate/Neutral เป็นพื้นหลัง; สีแดง/เหลือง/เขียวใช้เฉพาะระดับความเสี่ยง)
- ใส่ Badge มุมจอชัดเจน: `DEMO / ข้อมูลจำลองเพื่อการสาธิต`
- ซ่อนศัพท์เทคนิคในหน้า UI ทั้งหมด (ใช้ภาษาชาวบ้านและคำสั่งการ)
- Route หลัก 3 หน้า:
  - `/citizen` — กรอบมือถือ/LIFF ชาวบ้าน: สถานะ PM2.5 + คุณภาพน้ำแบบไฟจราจร, แผนที่ย่อส่วน, ปุ่มใหญ่แจ้งเหตุ (เปิด Modal เพิ่มเคสเข้า State ได้)
  - `/officer` — กรอบแชต/การ์ดสไตล์ LINE Flex Message สำหรับผู้ช่วยกำนัน/อบต.: กด `รับงาน` -> `ถ่ายรูปปิดงาน` (อัปโหลดรูปหรือใช้รูปจำลอง)
  - `/war-room` — Split-screen สำหรับปลัดอำเภอ/ผู้บริหาร: ซ้ายเป็นแผนที่ Leaflet ปักหมุดตามสถานะ (คลิกแล้วดูรายละเอียด), ขวาเป็น KPI 3 ใบ (จุดเสี่ยงทั้งหมด, อัตราปิดงาน %, งานค้าง) + ตารางกรองสถานะได้

## 4. Folder Structure
```text
maesuai-alert-hub/
├── SPEC.md
├── src/
│   ├── app/
│   │   ├── layout.tsx
│   │   ├── page.tsx
│   │   ├── citizen/page.tsx
│   │   ├── officer/page.tsx
│   │   └── war-room/page.tsx
│   ├── components/
│   │   ├── TopNav.tsx
│   │   ├── MaeSuaiMap.tsx
│   │   └── StatusBadge.tsx
│   ├── data/
│   │   └── mockIncidents.ts
│   ├── store/
│   │   └── useIncidentStore.ts
│   └── types/
│       └── incident.ts

```

## 5. Data Contracts (`src/types/incident.ts`)

```ts
export type IncidentType = 'hotspot' | 'water_quality' | 'flood';
export type IncidentStatus = 'pending' | 'accepted' | 'resolved';
export type RiskLevel = 'low' | 'medium' | 'high';

export interface Incident {
  id: string;
  type: IncidentType;
  title: string;
  subdistrict: string;
  coordinates: [number, number];
  riskLevel: RiskLevel;
  source: string;
  assignedTo: string;
  status: IncidentStatus;
  description: string;
  reportedAt: string;
  evidenceImage?: string;
}

```

## 6. Seed Coordinates (อ.แม่สรวย)

* ต.วาวี / ดอยช้าง: `[19.8142, 99.5125]`
* ต.แม่สรวย (เขื่อน/ท้ายน้ำ): `[19.6580, 99.5205]`
* ต.ศรีถ้อย: `[19.6050, 99.5680]`
* ต.ท่าก๊อ: `[19.5520, 99.5050]`

## 7. GitHub Copilot Execution Prompt

> อ่านไฟล์ `SPEC.md` แล้วสร้างโปรเจกต์ Next.js (App Router) ตามโครงสร้างและสัญญาข้อมูลที่กำหนด เริ่มจากติดตั้งแพ็กเกจ (`leaflet`, `@types/leaflet`, `lucide-react`, `zustand`) สร้าง `src/types/incident.ts`, `src/data/mockIncidents.ts`, `src/store/useIncidentStore.ts` และ `src/components/MaeSuaiMap.tsx` (ห้าม SSR error) จากนั้นสร้าง 3 หน้า `/citizen`, `/officer`, `/war-room` ให้เชื่อม state กันครบถ้วน พร้อมปุ่มสลับมุมมองบน TopNav และตรวจสอบ `npm run lint` / typecheck ให้ผ่าน

## 8. Phase 2 Notes (Go + LINE LIFF)

* แยก Endpoint Ingestion สำหรับ NASA FIRMS, Air4Thai/DustBoy, ThaiWater + Webhook รับ event จาก LINE OA
* เก็บ Audit Log การรับงาน/ปิดงาน พร้อมพิกัดและรูปหลักฐาน สำหรับทำรายงานสรุปส่งอำเภอและ อบจ.
