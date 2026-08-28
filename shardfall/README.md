# Shardfall (ขุดลง)

เกมมือถือแนวตั้ง ตกลงเหวไม่มีที่สิ้นสุด — 3D low-poly, three.js + TypeScript + Capacitor

สถานะ: **M0 (Scaffold) เสร็จ — รออนุมัติ** · ดู `STATUS.md`

## รัน

```bash
npm install
npm run dev      # dev server (เปิดบนมือถือผ่าน LAN ได้) · ?debug=1 = overlay งบ §3
npm test         # vitest — tuning ตรงกับ CLAUDE.md §5, key i18n ครบทั้ง 2 ภาษา
npm run smoke    # เปิดจริงในเบราว์เซอร์: Title สลับ 2 ภาษา + อ่านค่างบจาก overlay
npm run build    # tsc --noEmit && vite build → dist/
npm run lint     # tsc --noEmit
```

`npm run smoke` เปิด/ปิด dev server เอง และเซฟภาพไว้ที่ `.smoke/`
(ในเครื่องที่มี Chromium อยู่แล้วให้ตั้ง `CHROMIUM_PATH` หรือ `PLAYWRIGHT_BROWSERS_PATH`)

มือถือ:

```bash
npx cap add android   # ครั้งแรกเท่านั้น — android/ ios/ เป็นผลลัพธ์ ไม่ commit
npm run build && npx cap sync && npx cap run android
```

## ไฟล์

- `CLAUDE.md` — กฎ ขอบเขต stack milestone (source of truth)
- `STATUS.md` — อยู่ milestone ไหน ทำอะไรไปแล้ว คำถามค้าง
- `docs/GDD.md` — design ทั้งหมด: biome, บล็อก, ศัตรู, ปืน, คริสตัล, monetization
- `docs/ARCH.md` — เส้นแบ่ง `core/` (2D ล้วน) กับ `render/` (three) + flow 1 เฟรม
- `docs/prototype/dig-down-v3.html` — prototype 2D ฟีลมาตรฐาน (เปิดในเบราว์เซอร์เล่นได้เลย)
- `src/config/tuning.ts` — ค่าฟิสิกส์/บาลานซ์ทั้งหมด ที่เดียว (test บังคับให้ตรงกับ CLAUDE.md §5)

## CI

`.github/workflows/shardfall-ci.yml` **ที่ root ของ repo** (GitHub อ่าน workflow จากที่นั่นที่เดียว)
กรอง path เฉพาะ `shardfall/**` — ย้ายเกมออกไป repo ใหม่ต้องยกไฟล์นี้ไปด้วย
