# ปีนฟ้า (Sky Climber)

เกมมือถือแนวตั้ง กระโดดขึ้นไม่มีที่สิ้นสุด — แตะค้างเพื่อชาร์จ ปล่อยเพื่อกระโดด
แตะซีกซ้าย/ขวาของจอเพื่อเลือกทิศ ชนขอบจอเด้งกลับ ลาวาไล่จากด้านล่าง

เล่นด้วยนิ้วเดียวทั้งเกม ไม่มีปุ่มเสมือนบนจอ

---

## ⚠️ โฟลเดอร์นี้อยู่ผิดที่ชั่วคราว

โปรเจกต์นี้ฝากอยู่ใน repo `fincalc-hub` **ชั่วคราว** เพราะยังสร้าง repo ใหม่ไม่ได้
**ไม่มีอะไรเกี่ยวข้องกับเว็บเครื่องคิดเลขการเงินที่อยู่ root ของ repo นี้เลย**

เวลาทำงานกับเกม:

- ยึด `sky-climber/CLAUDE.md` + `sky-climber/STATUS.md` เท่านั้น
- **ห้าม**ใช้กฎจาก `/CLAUDE.md`, `/BUILD_PLAN.md`, `/STATUS.md` ที่ root
- ทุกคำสั่ง (`npm run dev` ฯลฯ) ต้อง `cd sky-climber` ก่อนเสมอ

เมื่อสร้าง repo ใหม่ได้แล้ว ย้ายทั้งโฟลเดอร์ออกได้ทันที — ไม่มีไฟล์ไหนข้างในอ้างถึง repo แม่

---

## เอกสาร

| ไฟล์ | คืออะไร |
|---|---|
| `CLAUDE.md` | Single source of truth — กฎ, tech stack, ค่าฟิสิกส์, milestone, กฎการทำงาน |
| `STATUS.md` | อยู่ milestone ไหน ทำอะไรไปแล้ว ค้างอะไร คำถามถึงเจ้าของ — **อัปเดตทุก session** |
| `docs/GDD.md` | Game design ละเอียด: ตัวละคร ศัตรู ไอเทม biome คะแนน tutorial shop |
| `docs/RESEARCH.md` | สำรวจระบบของเกมมือถือดังๆ + ตารางว่าเราทำอะไร ไม่ทำอะไร เพราะอะไร |
| `docs/ROADMAP.md` | แผน Phase 1–7 และเหตุผลที่สถาปัตยกรรมรองรับได้ |
| `docs/SUPABASE.md` | วิธีเปิดอันดับออนไลน์ (SQL + policy + ข้อจำกัดกันโกง) |
| `docs/prototype/` | ไฟล์ prototype ที่เป็นมาตรฐานฟีลกระโดด (ยังไม่มีไฟล์) |
| `docs/STORE.md` | (Phase 6) ข้อความ/สกรีนช็อต/ไอคอนสำหรับสโตร์ |

## สถานะปัจจุบัน

**Phase 3 เสร็จ — เล่นได้จริง มีสไปรต์และเพลงแล้ว** ครอบ M0 + M1 + M3 และ M2/M4 ส่วนใหญ่
รายละเอียดและคำถามถึงเจ้าของอยู่ใน `STATUS.md`

## เริ่มเล่น

```bash
cd sky-climber
npm install
npm run dev          # เปิด http://localhost:5173
```

เล่นด้วยเมาส์/นิ้ว: กดค้างเพื่อชาร์จ ปล่อยเพื่อกระโดด กดฝั่งซ้าย/ขวาเพื่อเลือกทิศ
คีย์บอร์ดสำหรับ dev: `←/→` เลือกทิศ, `Space` ชาร์จ/ปล่อย

## คำสั่งทั้งหมด

```bash
npm run dev          # เว็บ dev server
npm test             # vitest (107 tests)
npm run bot -- --runs 1000   # bot จำลองเล่น พิสูจน์ reachability + เส้นบาลานซ์
npm run build        # Vite -> dist/
npm run smoke        # ทดสอบบนเบราว์เซอร์จริง (ต้องรัน dev ค้างไว้)
npm run artifact     # บิลด์เป็นไฟล์ HTML เดียวจบ เปิดเล่นบนมือถือได้เลย
npx cap sync         # (Phase 6) copy dist -> android/ios
```

## สถาปัตยกรรม

```
src/sim/      กฎเกมทั้งหมด — TypeScript ล้วน ไม่มี Phaser ไม่มี DOM
src/render/   การวาดภาพ — อยู่หลัง interface Renderer สลับทั้งชุดได้
src/systems/  save / อันดับ / โฆษณา / โซเชียล — ทุกตัวอยู่หลัง interface
src/scenes/   ตัวประสาน บางที่สุด
src/config/   ค่าทั้งหมด: tuning, biome, item, stage, skin, i18n
```

แยกแบบนี้เพื่อให้เปลี่ยนกราฟิกเป็น 3 มิติ, ต่ออันดับกับ Supabase, หรือใส่ AdMob จริง
ได้โดยไม่ต้องแตะกฎเกมและ unit test เลย — ดู `docs/ROADMAP.md`

## Tech stack

Phaser 4 + TypeScript · Vite · Capacitor 6 (iOS/Android) · AdMob · Supabase (leaderboard)
รายละเอียดและเหตุผลอยู่ใน `CLAUDE.md` §2 — **ห้ามเพิ่ม dependency นอกตารางนั้นโดยไม่ถาม**
