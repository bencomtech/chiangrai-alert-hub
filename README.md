# ศูนย์เฝ้าระวังและสั่งการ จ.เชียงราย (18 อำเภอ 124 ตำบล)

ระบบเฝ้าระวังฝุ่น ไฟป่า น้ำหลาก คุณภาพน้ำ และวงจรแจ้งเหตุ → รับงาน → ปิดงานพร้อมรูป (Next.js + PostgreSQL + LINE Login)

## เริ่มใช้งาน

```bash
docker compose up -d          # PostgreSQL (พอร์ต 5433)
cp .env.example .env.local    # แล้วแก้ค่าให้ครบ
npm install
npm run db:migrate
npm run dev -- -p 3001
```

ปุ่มเข้าสู่ระบบสำหรับนักพัฒนาต้องตั้ง `ALLOW_DEV_LOGIN=true` และจะไม่ทำงานเลยเมื่อ `NODE_ENV=production` หรือเมื่อตั้งค่า LINE แล้ว

## Deploy ฟรี (Vercel + Neon + GitHub Actions)
ไม่ต้องมีเซิร์ฟเวอร์เอง: รูปหลักฐานเก็บใน Postgres และอ่าน PDF ด้วย JavaScript (ไม่ต้องมี `pdftotext`)

1. **ฐานข้อมูล** — สมัคร [neon.tech](https://neon.tech) สร้างโปรเจกต์ แล้วคัดลอก connection string (แบบ pooled) เป็น `DATABASE_URL` จากนั้นรัน `DATABASE_URL='…' npx tsx scripts/migrate.ts` หนึ่งครั้ง
2. **เว็บ** — push โค้ดขึ้น GitHub แล้ว import ที่ [vercel.com](https://vercel.com) (แพ็กเกจ Hobby) ตั้ง Environment Variables:
   `DATABASE_URL`, `SESSION_SECRET` (สุ่ม `openssl rand -hex 32`), `APP_BASE_URL` (เช่น `https://ชื่อ.vercel.app`, ไม่มี `/` ท้าย), `CRON_SECRET` (สุ่มอีกค่า), `LINE_CHANNEL_ID`, `LINE_CHANNEL_SECRET`, `ADMIN_LINE_USER_IDS` (ใส่ทีหลังได้) ห้ามตั้ง `ALLOW_DEV_LOGIN`
3. **ดึงข้อมูลอัตโนมัติ** — ที่ GitHub repo → Settings → Secrets → Actions เพิ่ม `APP_URL` (เหมือน `APP_BASE_URL`) และ `CRON_SECRET` (ค่าเดียวกับบน Vercel) workflow `.github/workflows/ingest.yml` จะเรียกทุก 15 นาที (GitHub อาจเลื่อนได้บ้างช่วงโหลดสูง)
4. **LINE** — ดูหัวข้อถัดไป

หมายเหตุ: Vercel Hobby ใช้ได้เฉพาะงานที่ไม่ใช่เชิงพาณิชย์ ถ้าเป็นระบบของหน่วยงานรัฐให้ตรวจเงื่อนไขการใช้งาน ทางเลือกอื่นคือ VPS หรือเครื่องของหน่วยงานเอง (ใช้ `npm run build && npm start`)

## LINE Login
1. เข้า [developers.line.biz](https://developers.line.biz) → สร้าง Provider → สร้าง channel ชนิด **LINE Login** (เลือกแพลตฟอร์ม Web app)
2. แท็บ LINE Login → **Callback URL** ใส่ `{APP_BASE_URL}/api/auth/line/callback`
3. คัดลอก **Channel ID** และ **Channel secret** (แท็บ Basic settings) ไปตั้งเป็น `LINE_CHANNEL_ID`, `LINE_CHANNEL_SECRET`
4. เปลี่ยนสถานะ channel เป็น **Published** (ไม่เช่นนั้นเฉพาะผู้พัฒนาที่ล็อกอินได้)
5. **ผู้บริหารคนแรก**: ล็อกอินด้วย LINE หนึ่งครั้ง แล้วดู userId ด้วย SQL `select display_name, line_user_id from users;` (Neon → SQL Editor) นำค่าไปใส่ `ADMIN_LINE_USER_IDS` (คั่นหลายคนด้วย `,`) แล้ว redeploy ล็อกอินใหม่จะได้สิทธิ์ผู้บริหาร จากนั้นกำหนดเจ้าหน้าที่ที่ `/war-room/users`

## อัปเกรดจากเวอร์ชันนำร่อง (อ.แม่สรวย)
รัน `db/schema.sql` ใหม่หนึ่งครั้ง (Neon → SQL Editor หรือ `npm run db:migrate`) ก่อน deploy โค้ดใหม่ ระบบจะเพิ่มคอลัมน์ `district` และกำหนดข้อมูลเดิมเป็น อ.แม่สรวย

## แจ้งเตือนผ่าน LINE (ไม่บังคับ)
สร้าง LINE Official Account (Messaging API) ใน **Provider เดียวกับ LINE Login** (เพื่อให้ userId ตรงกัน) ออก Channel access token (long-lived) ตั้งเป็น `LINE_MESSAGING_TOKEN` แล้วให้เจ้าหน้าที่และผู้ใช้ **เพิ่มบัญชีนี้เป็นเพื่อน** ระบบจะส่ง: เหตุใหม่ให้เจ้าหน้าที่ของอำเภอ/ตำบลนั้น (จุดความร้อนรวมเป็นข้อความเดียวต่อตำบล), และแจ้งผู้แจ้งเมื่อมีผู้รับเรื่องและเมื่อปิดงาน แพ็กเกจฟรีจำกัดจำนวนข้อความต่อเดือน

## บทบาท
- หน้าแรก `/` เปิดสาธารณะ ไม่ต้องเข้าสู่ระบบ (ดูฝุ่น น้ำ แผนที่ เหตุการณ์) — เข้าสู่ระบบด้วย LINE เมื่อจะแจ้งเหตุ
- เจ้าหน้าที่ → `/officer` · ผู้บริหาร → `/war-room`
- หน้าสาธารณะไม่แสดงรายละเอียดที่ประชาชนพิมพ์ รูปถ่าย หรือชื่อผู้รับงาน และซ่อนเรื่องที่ประชาชนแจ้งจนกว่าเจ้าหน้าที่จะรับงาน
- ผู้บริหารกำหนดบทบาทและอำเภอ (ระบุตำบลหรือไม่ก็ได้) ของเจ้าหน้าที่ที่ `/war-room/users` เจ้าหน้าที่ที่ยังไม่มีอำเภอจะไม่เห็นงานใดเลย

## ข้อมูลจริง
- ฝุ่น PM2.5: Air4Thai (สถานีใกล้สุด)
- ระดับน้ำ: ThaiWater (สสน.) — สร้างเหตุน้ำหลากอัตโนมัติทั้งจังหวัดเมื่อระดับเตือนภัย ≥ 4
- จุดความร้อน: NASA FIRMS ทั้งจังหวัด (ต้องตั้ง `FIRMS_MAP_KEY`) ระบุอำเภอ/ตำบลจากจุดกึ่งกลางตำบลที่ใกล้สุด (ไม่เกิน 15 กม.) จึงอาจคลาดเคลื่อนตามแนวเขตและตัดจุดนอกประเทศ/นอกจังหวัดไม่ได้ทั้งหมด
- สารหนูในแม่น้ำ: รายงานคุณภาพน้ำผิวดินรายเดือนของ สสภ.1 กรมควบคุมมลพิษ (PDF จาก epo01.pcd.go.th ดึงทุก 6 ชม.) อ่านด้วย JavaScript (`unpdf`) ไม่ต้องติดตั้งโปรแกรมเพิ่ม ถ้าอ่านตารางไม่ตรงรูปแบบจะไม่แสดงค่า และขึ้นสถานะผิดพลาดในห้องสั่งการ
- น้ำดื่มรายตำบล: ผู้บริหารกรอกเอง (ไม่มีแหล่งข้อมูลสาธารณะ)

ดึงข้อมูลเมื่อมีคนเปิดระบบ (TTL 15 นาที) และ **ต้องตั้ง cron เรียกทุก 15 นาที** เพื่อให้ข้อมูลและเหตุน้ำหลากอัตโนมัติทำงานแม้ไม่มีคนเปิดเว็บ:

```
*/15 * * * * curl -fsS -X POST -H "Authorization: Bearer $CRON_SECRET" https://YOUR-DOMAIN/api/cron/ingest
```

แต่ละแหล่งจะดึงใหม่เฉพาะเมื่อเกิน TTL ของตัวเอง (สารหนู 6 ชม.) ผลตอบกลับมีสถานะรายแหล่ง (`sources[].ok/message`) ใช้ตั้งการแจ้งเตือนเมื่อ `ok` เป็น false ได้ ตั้ง `CRON_SECRET` เป็นค่าสุ่มยาว (`openssl rand -hex 32`)

## การป้องกัน
- Rate limit ต่อ IP (ในหน่วยความจำของแต่ละ instance — หลัง reverse proxy ต้องให้ proxy เขียนทับ `X-Forwarded-For` และควรมี rate limit ชั้นนอกเพิ่ม) + จำกัดแจ้งเหตุ 5 ครั้ง/ชม./ผู้ใช้
- ตรวจ Origin ทุกคำขอที่เปลี่ยนข้อมูล (CSRF) + cookie แบบ HttpOnly/SameSite=Lax
- Security headers (CSP, X-Frame-Options, HSTS ฯลฯ) ใน `next.config.ts`
- หน้าสาธารณะเบลอพิกัดเรื่องที่ประชาชนแจ้งราว 1 กม. และรูปหลักฐานเปิดดูได้เฉพาะเจ้าหน้าที่/ผู้บริหาร
