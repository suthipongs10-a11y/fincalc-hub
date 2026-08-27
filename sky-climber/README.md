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
| `docs/prototype/` | ไฟล์ prototype ที่เป็นมาตรฐานฟีลกระโดด |
| `docs/STORE.md` | (M6) ข้อความ/สกรีนช็อต/ไอคอนสำหรับสโตร์ |

## สถานะปัจจุบัน

**M0 ยังไม่เริ่ม** — ตอนนี้มีแต่เอกสาร ยังไม่มีโค้ด ยังไม่มี `package.json`
กำลังรอเจ้าของอ่าน `docs/GDD.md` แล้วอนุมัติก่อนเริ่ม scaffold (ตาม CLAUDE.md §10)

## คำสั่ง (จะใช้ได้หลัง M0)

```bash
cd sky-climber
npm run dev          # เว็บ dev server
npm test             # vitest
npm run bot          # จำลองเล่น N รอบ รายงาน reachability + ความสูงเฉลี่ย
npm run build        # Vite -> dist/
npx cap sync         # copy dist -> android/ios
npx cap run android  # รันบนเครื่องจริง
```

## Tech stack

Phaser 4 + TypeScript · Vite · Capacitor 6 (iOS/Android) · AdMob · Supabase (leaderboard)
รายละเอียดและเหตุผลอยู่ใน `CLAUDE.md` §2 — **ห้ามเพิ่ม dependency นอกตารางนั้นโดยไม่ถาม**
