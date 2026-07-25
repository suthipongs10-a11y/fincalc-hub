# CLAUDE.md — ยืมเงิน.com (sites/yumngen)

เว็บข้อมูล + เครื่องมือคำนวณ เรื่องยืมเงิน/สินเชื่อ ตลาดไทย ภาษาไทย
โดเมน: ยืมเงิน.com (punycode `xn--72c0bwad6gpa8d.com`) — AdSense อนุมัติแล้ว
แผนแม่บท: `SEO_PLAN.md` (7 clusters ≈ 87 หน้า) · สถานะรายงวด: `STATUS.md`

## กติกาเหล็ก (อ่านก่อนแก้อะไร)

1. **Positioning ห้ามแตก:** เว็บนี้ไม่ใช่ผู้ให้กู้ ไม่ใช่นายหน้า ไม่มีฟอร์มสมัคร
   สินเชื่อ ไม่เก็บข้อมูลผู้ใช้ — ห้ามเพิ่มฟีเจอร์ที่ขัดข้อนี้เด็ดขาด (กฎหมาย +
   AdSense YMYL) แนะนำเฉพาะผู้ให้บริการมีใบอนุญาต ธปท./กำกับโดยทางการ
2. **ทุกตัวเลขมีที่มา:** ดอกเบี้ย วงเงิน โค้ด USSD ค่าธรรมเนียม → อยู่ใน data
   file (`src/data/*.json`) พร้อม `meta.sources` + `verifiedDate` เสมอ
   ห้าม hard-code ในเนื้อหา — และแสดง "ตรวจสอบล่าสุด" บนหน้า
3. **Engine = plain JS + JSDoc ใน `src/lib/`** ทดสอบด้วย Node ก่อนขึ้นทุกตัว
   (`npm test`) — โค้ดที่เทสต์คือโค้ดที่รันในเบราว์เซอร์ ห้ามมีสูตรสองชุด
4. **Gate ทุก milestone:** build ผ่าน · `npm test` ผ่าน · ลิงก์ภายในไม่เสีย ·
   Lighthouse mobile ≥95 ทุกหมวด (ตรวจจริงด้วย chromium ใน /opt/pw-browsers)
5. เนื้อหา "เงินกู้นอกระบบ/แอพเถื่อน" = โทนเตือนภัยเท่านั้น ห้ามเป็น guide การใช้
6. วันที่แสดงผลเป็น พ.ศ. (helper ใน `src/lib/th.js`) · เงินหน่วยบาท
7. Slug อังกฤษ เนื้อหาไทย · trailingSlash always · schema: WebApplication/
   Article/BreadcrumbList (FAQ เป็น on-page content ไม่ใส่ FAQPage schema)
8. Commit prefix: `yumngen: ...` (ตามธรรมเนียม repo ราก)
9. AdSense (M5) ใส่เมื่อเจ้าของสั่งเท่านั้น — ตำแหน่งเตรียมไว้ที่ `<!-- AD_SLOT -->`

## เทคนิค

- Astro 5 + Tailwind 4 (`@tailwindcss/vite`) โทเคนสี blue/accent/warn ใน
  `src/styles/global.css` (มี yc-* form classes เป็น global — บทเรียน
  specificity จาก payofflogic)
- ฟอนต์: system stack (มี Noto Sans Thai/Leelawadee fallback) — ห้ามเพิ่ม webfont
- รันคำสั่งจากในโฟลเดอร์นี้เท่านั้น (`sites/yumngen/`)
- Deploy: Cloudflare Pages โปรเจ็คแยก root = `sites/yumngen` (เจ้าของตั้งค่า)
- ภาพ: Illustration.astro (inline SVG) + og.png จาก `scripts/og-image.mjs`
  — ไม่ใช้ stock photo
