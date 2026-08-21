# STATUS.md — ยืมเงิน.com

> อัปเดตไฟล์นี้ก่อนจบทุก session

## สถานะปัจจุบัน
- **Milestone:** M1 เสร็จ — cluster ยืมเงินค่ายมือถือ 8 หน้า (hub, ais,
  true, dtac, ยืมเน็ต×3, compare, repay) + เครื่องมือ /calc/loan/ +
  /calc/car/ + /calc/ hub รวมทั้งเว็บ **19 หน้า**
- **Gate M1:** build ผ่าน · engine tests ผ่าน · 0 broken links (19 หน้า) ·
  Lighthouse 100×4 บน 3 template (airtime hub, airtime page, calc) ·
  ทดสอบ calculator จริงใน browser — ค่าตรง engine ทุกตัว
- **ข้อมูลค่าย:** src/data/carriers.json ตรวจไขว้ ≥2 แหล่ง/ค่าย ลงวันที่
  2026-07-25 (หน้า official เข้าจาก sandbox ไม่ได้ — 403) · ตัด NT ออก
  เพราะ verify ไม่ได้พอ · โค้ดจริง: AIS *602#, True *919*x#, dtac *110*n#
  (โค้ดใน mockup เจ้าของผิดทั้ง 3 — แจ้งเจ้าของแล้วตั้งแต่รอบแผน)
- **M2 เสร็จ:** /apps/ 10 หน้า (hub + 6 แอพ dynamic จาก apps.json +
  check-legal + illegal-warning + illegal-harassment) + /urgent/ 11 หน้า
  (hub + 10 จำนวน dynamic จาก urgent.js) — รวมทั้งเว็บ **40 หน้า**
- **Gate M2:** build ผ่าน · tests ผ่าน · 0 broken links (40) · similarity
  หน้า urgent สูงสุด 28.4% (<70%) · Lighthouse 100×4 ทั้ง 4 template ·
  ตัวเลขค่างวดทุกตัวใน urgent.js ตรวจกับ engine แล้ว (แก้ 16 จุดที่คลาด)
- **ข้อมูลแอพ:** apps.json มี 6 แอพที่ตรวจไขว้ได้ครบ (LINE BK, Finnix,
  เงินทันเด้อ, KKP Cash Now, Krungsri iFIN, Rabbit Cash) — แอพที่เหลือ
  ในแผน (Promise, เงินติดล้อ, ศรีสวัสดิ์, KTC พี่เบิ้ม, TrueMoney,
  SPayLater, LazPayLater) รอ verify แล้วเพิ่มใน M3/M4
- **M3 เสร็จ:** /loans/ 11 หน้า — hub (แผนที่ประเภทสินเชื่อ+เพดานดอกเบี้ย),
  /loans/personal/ hub เทียบ 6 ธนาคาร + dynamic รายธนาคารจาก banks.json
  (kbank/scb/krungsri/krungthai/ttb/gsb — ยึดข้อเท็จจริงเสถียร ไม่ลอกเรต
  รายวัน + ตารางค่างวดตัวอย่างจาก engine), no-payslip, bad-credit,
  guarantor — รวมทั้งเว็บ **51 หน้า**
- **Gate M3:** build ผ่าน · tests ผ่าน · 0 broken links (51) · Lighthouse
  100×4 ทั้ง 4 template (แก้ contrast text-blue-500→600 ใน loans hub)
- **M4 เสร็จ:** /knowledge/ 7 หน้า — hub, เช็คเครดิตบูโร, คลินิกแก้หนี้,
  กฎหมายทวงถามหนี้, หนี้นอกระบบ ทางออก, เพดานดอกเบี้ยตามกฎหมาย (หน้า
  reference กลาง), คำศัพท์การเงิน 12 คำ — รวมทั้งเว็บ **58 หน้า** nav ครบ
  6 เมนูตาม mockup แล้ว
- **Gate M4:** build ผ่าน · tests ผ่าน · 0 broken links (58) · Lighthouse
  100×4 ทั้ง 3 template
- **M6 เสร็จ (2026-07-25):** ads.txt (pub-3381605860539529 — บัญชีเดียว
  กับ payofflogic) + เครื่องคำนวณใหม่ 4 ตัว (ผ่อนบ้าน/DSR/บัตรกดเงินสด/
  เงินฝาก — engine ใหม่ extra.js มีเทสต์เทียบ closed-form) + หน้า
  จำนำทะเบียน + คู่มือบัตรกดเงินสด — รวมทั้งเว็บ **64 หน้า**
- **Gate M6:** build ผ่าน · tests 3 ชุดผ่าน · 0 broken links (64) ·
  browser-test เครื่องคำนวณ 4 ตัวตรง engine (รวมเคสเตือนจ่ายไม่พอดอก) ·
  Lighthouse 100×4 ทั้ง 3 template ใหม่
- **M7 เสร็จ (2026-07-26) — Internal linking + type pages ครบ:**
  วิเคราะห์กราฟลิงก์จริงจาก dist (นับเฉพาะ in-content ไม่รวม nav/footer)
  → แก้ระบบ related ของ dynamic templates (apps/urgent/banks) เป็นแบบ
  **หมุนวน (circular)** ให้ inbound กระจายเท่ากัน, เพิ่ม cross-cluster links
  (airtime→urgent/apps, calc↔loans guides), หน้าแรกเพิ่ม 2 section ตาม
  mockup (เครื่องมือยอดนิยม 6 + เรื่องที่คนหาบ่อย 10 ลิงก์ลึก), footer เพิ่ม
  คอลัมน์ยอดนิยม 7 ลิงก์ + สร้างหน้า type ที่เหลือ: สินเชื่อบ้าน, สินเชื่อรถ
  (เช่าซื้อ), SME — ครบ 5 ประเภทตาม mockup รวมทั้งเว็บ **67 หน้า**
- **Gate M7:** ทุกหน้า (ยกเว้น legal) มี in-content inbound ≥2 — ไม่มีหน้า
  อ่อนเหลือ · 0 broken links (67) · tests 3 ชุดผ่าน · Lighthouse 100×4
- **Responsive audit (2026-07-26) ผ่านครบ:** สแกน 67 หน้า × 320/360/390px
  — overflow แนวนอน 0 หน้า (แก้ /privacy/ ด้วย overflow-wrap ที่ body) ·
  ฟอนต์ <12px ไม่มี · ตารางทุกตัวอยู่ใน overflow-x-auto · tap target
  ต่ำกว่าเกณฑ์จุดเดียวคือลิงก์ breadcrumb (16px) → แก้เป็น 32px ด้วย
  py-2/-my-2 โดยแถบไม่สูงขึ้น · Lighthouse ยัง 100×4
- **M8 เสร็จ (2026-07-26) — เครื่องคำนวณรีไฟแนนซ์:** /calc/refinance/
  (engine refi.js พอร์ตจาก payofflogic + เทสต์ 13 เคสใน refi-check.mjs
  รวมเข้า npm test แล้ว) จุดขาย: คิด 2 ชั้น — จุดคืนทุน + ภาพรวมทั้งสัญญา
  พร้อมกล่องเตือน "กับดักยืดงวด" เมื่อค่างวดเบาลงแต่รวมแล้วแพงขึ้น ·
  ลิงก์เข้า 3 ทาง (calc hub, calc/home, loans/home-loan) —
  รวมทั้งเว็บ **68 หน้า**
- **Gate M8:** build ผ่าน · tests 4 ชุดผ่าน · 0 broken links (68) ·
  browser-test 4 เคสตรง engine ทุกตัว (รวมเคสเตือนยืดงวด + บวกค่าใช้จ่าย
  เข้ายอดกู้) · Lighthouse 100×4 · overflow @360px = 0
- **On-page SEO audit (2026-07-26) — คะแนน 98/100:** สแกน 68 หน้าจาก dist
  (title/desc/H1/canonical/OG/schema/alt/sitemap/anchor/ความยาวเนื้อหา) —
  critical = 0 ตั้งแต่ก่อนแก้ · แก้ WARN ทั้งหมด 61 จุด: title ยาวเกิน 70
  ตัวอักษร ~40 หน้า (สูงสุด 100 → ตอนนี้ max 70), description ยาวเกิน
  (สูงสุด 330 → max 177), เติมเนื้อหา /calc/ hub (บาง 1,009 chars →
  มี section วิธีใช้+ลิงก์) · template dynamic ใช้ชื่อย่อคุมความยาว
  (apps: ตัดวงเล็บ, banks: bankShort+prodShort) · เหลือ INFO อย่างเดียว:
  หน้า legal ไม่มี BreadcrumbList schema (ตั้งใจ — ไม่ใช่หน้า SEO) ·
  Lighthouse ยัง 100×4
- **M9 เสร็จ (2026-08-21) — 6 หน้าใหม่จาก long-tail keyword research:**
  วิจัยคำค้นผ่าน SERP ไทย (WebSearch) ยืนยันดีมานด์ก่อนสร้างทุกหน้า —
  (1) /calc/affordability/ "เงินเดือนเท่านี้กู้ได้เท่าไหร่" engine ใหม่
  afford.js (ผกผัน pmt, DSR-based) + afford-check.mjs 8 เคสเข้า npm test
  + ตารางเงินเดือน 15k-100k คำนวณจาก engine ตอน build
  (2) /knowledge/salary-garnishment/ อายัดเงินเดือน (ป.วิ.แพ่ง ม.302:
  ≤20,000 อายัดไม่ได้/ไม่เกิน 30%/เหลือ ≥20,000/โบนัส 50%)
  (3) /knowledge/student-loan-debt/ หนี้ กยศ (พ.ร.บ. 2566: ดอก ≤1%
  เบี้ยปรับ ≤0.5%, ปรับโครงสร้างออนไลน์ลดเบี้ยปรับ 100%, ผิดนัด >6 งวดสิทธิ์หลุด)
  (4) /knowledge/cant-pay-home-loan/ ผ่อนบ้านไม่ไหว 6 ทางออก (+คุณสู้เราช่วย
  ระบุชัดว่าเป็นรอบประกาศ ให้เช็ค bot.or.th)
  (5) /knowledge/pico-finance/ พิโกไฟแนนซ์ (คลัง/สศค. 1359.go.th: 36%
  ลดต้นลดดอก ≤50k, พิโกพลัส ≤100k ส่วนเกิน 50k ≤28%)
  (6) /loans/debt-consolidation/ สินเชื่อรวมหนี้ (เกณฑ์ ธปท. รวมหนี้เข้าบ้าน
  ดอก ≤บ้าน+2%) — รวมทั้งเว็บ **74 หน้า**
- **Gate M9:** build ผ่าน 74 หน้า · tests 5 ชุดผ่าน · 0 broken links ·
  inbound ≥3 ทุกหน้าใหม่ (ถักจาก index 3 หมวด + 7 หน้าเดิม) · title ≤70 /
  desc ≤180 ทุกหน้าใหม่ · browser-test เครื่องคำนวณ 3 เคสตรง engine ·
  Lighthouse 100/100/96/100 (96 = console error ของ adsbygoogle ใน
  localhost เท่านั้น — โปรดักชันไม่เกิด, gate ≥95 ผ่าน)
- **Backlog (เฟสถัดไป — ทุกตัวต้อง verify ข้อมูลก่อน จึงเหมาะทำเป็นรอบใหม่):**
  แอพเพิ่ม (Promise, เงินติดล้อ, ศรีสวัสดิ์, KTC พี่เบิ้ม, SPayLater),
  บัตรกดเงินสดรายใบ ×5, หน้าอัตราดอกเบี้ยวันนี้ (C7)
- **M5 AdSense: เปิดแล้ว (2026-08-21)** — เจ้าของสั่งเปิด Auto ads,
  สคริปต์ ca-pub-3381605860539529 อยู่ใน <head> ของ BaseLayout ครบทุกหน้า
  (ads.txt ขึ้นก่อนหน้านี้แล้ว) — ตำแหน่ง/ความถี่โฆษณาปรับใน AdSense
  dashboard → Auto ads ไม่ต้องแก้โค้ด

## งานฝั่งเจ้าของ (ทำเมื่อสะดวก)
1. สร้าง Cloudflare Pages โปรเจ็คใหม่: repo เดิม, **Root directory =
   `sites/yumngen`**, build command `npm run build`, output `dist`,
   `NODE_VERSION=22`, production branch = `claude/m0-milestone-398sab`
   (แบบเดียวกับ payofflogic) — ขั้นตอนเต็ม + วิธีแก้ build ล้ม อยู่ใน `README.md`
   ⚠️ ถ้าไม่ตั้ง Root directory จะ build ไม่ผ่านด้วย
   `ENOENT ... /opt/buildhome/repo/package.json` เพราะรากของ repo ไม่มี
   `package.json` (เป็น monorepo หลายเว็บ)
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
