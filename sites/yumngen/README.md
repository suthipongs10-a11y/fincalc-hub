# ยืมเงิน.com (`sites/yumngen`)

เว็บให้ข้อมูลการยืมเงิน/สินเชื่อในไทย + เครื่องมือคำนวณ (Astro 5 static)
รายละเอียดกติกาการทำงานอยู่ใน `CLAUDE.md` แผนเนื้อหาอยู่ใน `SEO_PLAN.md`
สถานะล่าสุดอยู่ใน `STATUS.md`

## รันในเครื่อง

รันคำสั่งทั้งหมด **ในโฟลเดอร์นี้** (`sites/yumngen`) ไม่ใช่ราก repo

```bash
npm install
npm run dev      # เซิร์ฟเวอร์ dev
npm test         # ชุดทดสอบสูตรคำนวณ (ต้องผ่านก่อน commit)
npm run build    # สร้าง dist/
npm run preview  # ดู dist ที่ build แล้ว
```

ต้องใช้ Node 22 (Astro 5 รองรับ 18.20.8 / ^20.3.0 / >=22) — มี `.nvmrc` กำกับไว้แล้ว

## Deploy ขึ้น Cloudflare Pages

เว็บนี้เป็น static ล้วน ไม่มี function ไม่มี binding ไม่มีฐานข้อมูล

repo นี้เป็น **monorepo หลายเว็บ** ดังนั้นต้องสร้าง Pages project **แยกของตัวเอง**
และ **ต้องตั้ง Root directory** ให้ชี้มาที่โฟลเดอร์นี้ ไม่งั้น build จะล้มด้วย
`ENOENT: ... open '/opt/buildhome/repo/package.json'` เพราะรากของ repo ไม่มี
`package.json`

1. Cloudflare dashboard: **Workers & Pages → Create → Pages → Connect to Git**
   เลือก repo `fincalc-hub`
2. ตั้งค่า build:
   - **Root directory:** `sites/yumngen` ← สำคัญที่สุด (ไม่ต้องมี `/` นำหน้า)
   - **Framework preset:** Astro
   - **Build command:** `npm run build`
   - **Build output directory:** `dist` (เป็น path เทียบกับ root directory)
   - **Environment variable:** `NODE_VERSION` = `22`
3. **Production branch:** `claude/m0-milestone-398sab`
   (Settings → Builds & deployments) เพราะงานยัง gate ที่เจ้าของตรวจก่อน merge
   เข้า `main` — เมื่ออนุมัติแล้วค่อยเปลี่ยนกลับเป็น `main`
4. Custom domain: `ยืมเงิน.com` → ระบบจะแสดงเป็น punycode
   `xn--72c0bwad6gpa8d.com` (โซนโดเมนต้องอยู่บัญชี Cloudflare เดียวกับ Pages
   project สำหรับ apex domain) — `site` ใน `astro.config.mjs` และ `SITE.url`
   ใน `src/config.ts` ชี้ไปที่โดเมนนี้อยู่แล้ว
5. หลัง deploy แรก: submit `https://xn--72c0bwad6gpa8d.com/sitemap-index.xml`
   ใน Google Search Console

### ทางเลือกสำรอง (ถ้าตั้ง Root directory ไม่ได้)

ปล่อย Root directory เป็นค่าว่าง แล้วใช้:

- **Build command:** `cd sites/yumngen && npm ci && npm run build`
- **Build output directory:** `sites/yumngen/dist`

วิธีนี้ได้ผลเหมือนกัน แต่ต้องใส่ `npm ci` เอง เพราะ Cloudflare จะไม่เห็น
`package.json` ที่รากและข้ามขั้นตอนติดตั้ง dependency ไป
