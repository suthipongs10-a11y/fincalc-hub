# STATUS.md — ยืมเงิน.com

> อัปเดตไฟล์นี้ก่อนจบทุก session

## สถานะปัจจุบัน
- **Milestone:** M0 เสร็จ — scaffold + หน้าแรก (hero + QuickCalc 3 โหมด) +
  legal 6 หน้า (about/editorial-policy/disclaimer/privacy/terms/contact)
  รวม 7 หน้า build ผ่าน
- **Gate M0:** engine tests ผ่าน (loan-check 7, flat-check 8 — รวม identity
  แปลง flat→effective) · Lighthouse mobile หน้าแรก 100×4, CLS 0 ·
  favicon/og.png/robots.txt ครบ
- **กำลังทำต่อ:** M1 — cluster ยืมเงินค่ายมือถือ 10 หน้า + /calc/loan/ +
  /calc/car/ (ต้อง verify ข้อมูลค่ายจากแหล่ง official ก่อน — โค้ดใน mockup
  เจ้าของไม่ตรงกับที่ค้นเจอ)

## งานฝั่งเจ้าของ (ทำเมื่อสะดวก)
1. สร้าง Cloudflare Pages โปรเจ็คใหม่: repo เดิม, **Root directory =
   `sites/yumngen`**, build command `npm run build`, output `dist`,
   production branch = `claude/m0-milestone-398sab` (แบบเดียวกับ payofflogic)
2. ผูกโดเมน ยืมเงิน.com (`xn--72c0bwad6gpa8d.com`) กับโปรเจ็คนั้น
3. ตั้งอีเมล contact@ ของโดเมนนี้ (ตอนนี้หน้า contact ใช้อีเมล payofflogic ชั่วคราว)
4. (หลัง M1-M2 ขึ้น) submit sitemap ใน GSC:
   `https://xn--72c0bwad6gpa8d.com/sitemap-index.xml`

## บันทึกการตัดสินใจ
- 2026-07-25 เจ้าของอนุมัติ SEO_PLAN ทั้งฉบับรวมข้อปรับ 4 ข้อ (ไม่ทำ lead form,
  ไม่ทำทีมงานสมมติ, ข่าว→หน้าดอกเบี้ย, ต้อง verify โค้ด USSD) และสั่ง
  "ทำงานไปทีละ M" ต่อเนื่อง
- Author entity: Thanakorn Praisee (คนเดียวกับ payofflogic)

## Session history
- 2026-07-25 — M0: scaffold Astro+Tailwind ธีมน้ำเงินตาม mockup, engines
  loan.js (พอร์ตจาก payofflogic) + flat.js (ดอกเบี้ยคงที่→effective, ใหม่,
  มีเทสต์ identity) + th.js (พ.ศ./บาท), Header มี hamburger ตั้งแต่แรก,
  QuickCalc hero (บ้าน=ลดต้นลดดอก, รถ=คงที่+แปลง effective), หน้า trust/legal
  ครบชุด, og.png ผ่าน sharp. Lighthouse 100×4 (แก้ contrast blue-500→600,
  role=tablist→group)
