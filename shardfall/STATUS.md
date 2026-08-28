# STATUS
Milestone ปัจจุบัน: **M0 (Scaffold)**
สถานะ: **รออนุมัติ** — gate M0 ผ่านครบแล้ว หยุดรอเจ้าของตาม CLAUDE.md §6

## ทำเสร็จ session ล่าสุด (2026-08-28)

### ก่อนเริ่ม: ตรวจ prototype v3 เทียบ `tuning.ts` §5

ได้ `dig-down-v3.html` แล้ว → คำถามข้อ 1 เดิมปิดได้ และค่า `GUNS` จริงอยู่ในไฟล์
(บล็อก M1 หายไป) ตรวจค่าใน §5 ทีละตัวกับ prototype: **ตรงทั้ง 12 ค่าที่ prototype นิยามไว้**
— G 1700 · FALL_MAX 760 · HOVER_VY 70 · SHOOT_KICK −170 · MOVE_SPD 190 · JUMP_VY −430 ·
STOMP_BOUNCE 420 · WATER base 28 / maxBonus 80 / perM .4 / rubber .85/.4 · PX_PER_M 10 ·
INV_TIME 1.5 · rowsPerLayer 4

### M0 — ครบตาม deliverable

| §6 ขอ | ทำแล้ว |
|---|---|
| Vite + TS + three + vitest | `package.json`, `vite.config.ts`, `vitest.config.ts`, `tsconfig.json` (strict) |
| Capacitor init | `capacitor.config.ts` (`android/` `ios/` เป็นผลลัพธ์ → gitignore) |
| i18n th/en | `src/i18n/{th,en}.json` + `index.ts` (`t()`, `setLang()`, จำภาษาไว้ข้ามการเปิดใหม่) |
| `tuning.ts` | `src/config/tuning.ts` — §5 ครบ พร้อมคอมเมนต์ว่าค่าไหนมาจากไหน |
| `?debug=1` overlay | `src/ui/Debug.ts` — fps / draw calls / triangles / pool + เทียบ `T.BUDGET` เอง |
| CI lint/test | `.github/workflows/shardfall-ci.yml` (ที่ root ของ repo — ดูคำถามข้อ 8) |

ไฟล์อื่นที่เพิ่ม: `index.html`, `src/main.ts`, `src/styles/main.css`,
`src/render/Scene.ts`, `src/ui/Title.ts`, `scripts/smoke.mjs`, `tests/`

### gate M0 — ผ่าน (วัดจริง ไม่ได้เดา)

> gate: *"`npm run dev` ขึ้น Title 2 ภาษาสลับได้, `npm test` ผ่าน"*

- `npm test` → **10 tests ผ่าน** (2 ไฟล์)
- `npm run smoke` → เปิดหน้าจริงใน Chromium แล้วยืนยัน:
  Title ขึ้นเป็นภาษาไทย · กด EN แล้วทุกข้อความเปลี่ยน (หัวเรื่อง/คำโปรย/วิธีเล่น/`<html lang>`) ·
  รีโหลดแล้วยังเป็น EN · กด TH กลับได้ · กดเริ่มเล่นแล้ว Title ปิด · `?debug=1` โชว์ค่าในงบ
- `npm run build` → ผ่าน · `dist/` = 552 KB

### สิ่งที่ตัดสินใจเอง (ตาม §7 "เลือกทางที่ระบบน้อยกว่า")

1. **UI ทุกอย่างเป็น HTML overlay** ตาม §4 — ไม่วาดตัวอักษรใน three เลย
   ข้อความจึงคมทุกความละเอียด และไม่กินงบ draw call แม้แต่ call เดียว
2. **จอลอจิคัล 360×640 คงที่ · `#frame` ถูก scale ทีเดียว** — ไม่มีที่ไหนถามว่าจอกว้างเท่าไร
   เลย์เอาต์จึงเหมือนกันทุกเครื่อง และการฉาย 1:1 ของกล้องมีขนาดอ้างอิงที่แน่นอน
   (บทเรียนจากเกมแรก: ของที่ขยับเข้าหากล้องนิดเดียว วาดออกมาไม่ตรงตำแหน่งที่มันอ้าง)
3. **`InstancedMesh` ตั้งแต่บรรทัดแรก** — โครงแบบ Mesh-ต่อบล็อกจะดูปกติตอน M0
   แล้วพังงบทันทีที่มีด่านจริง ตอนนั้นมันไม่ใช่การแก้ แต่เป็นการเขียนใหม่
4. **loop วาดอย่างเดียว** — accumulator fixed-timestep รอไปพร้อม simulation ที่ M1
   เขียนตอนนี้คือเขียน stepper ที่ไม่มีอะไรให้ step
5. **ภาษาเริ่มต้น = ไทยเสมอ** ไม่เดาจากภาษาเครื่อง (ดูคำถามข้อ 6)
6. **test บังคับให้ `tuning.ts` ตรงกับ CLAUDE.md §5** — test อ่าน §5 ออกมาจาก CLAUDE.md
   แล้วเทียบทีละค่า แก้ที่เดียวจะ fail ทันที (พิสูจน์แล้วว่า fail จริงโดยลองเปลี่ยน G เป็น 1701)
   นี่คือแรงเสียดทานที่ §7 ต้องการ: แก้ค่า = ต้องแก้เอกสารด้วย

## ค้างอยู่ / ขั้นต่อไป

1. **เจ้าของอนุมัติ M0** (§6: จบ M แล้วรออนุมัติ) — tag `m0-done`
2. ตอบคำถามข้อ 1 (`@kit` หรือ `src/systems/`) — **เปลี่ยนรูปงาน M1/M6 โดยตรง**
3. เริ่ม M1 (Core port): `src/core/` ครบตาม prototype v3 —
   grid, LevelGen, Physics, Player, Enemy 3 ตัว, Bullet, Water, Combo + BlockRenderer
   gate M1: ฟีลเหมือน v3 บนมือถือจริง · bot-play 1,000 รอบไม่มีชั้นที่ลงไม่ได้ · 60fps · draw calls ≤ 60
4. ของที่ M1 ต้องพอร์ตให้ตรง prototype (จดไว้กันลืม — อ่านจาก v3 แล้ว):
   - เงื่อนไขเด้งตอนเริ่มยิง: `!ground && ammo>0 && !kicked && vy>SHOOT_KICK`
   - กระสุนแบ่ง sub-step: `steps = ceil(vy*dt/12)` ไม่งั้นยิงเร็วแล้วทะลุบล็อก
   - กล้อง: `camY += ((y - H*.42) - camY) * min(1, dt*7)`
   - ความลึก: `(y + h - TILE*3) / PX_PER_M` · รีเซ็ต ammo/kicked ตอนแตะพื้นและตอนเหยียบ

## ตัวเลข perf ล่าสุด (เครื่องทดสอบ · fps · draw calls · tris · debris)

| | วัดได้ | งบ §3 |
|---|---|---|
| draw calls | **1** | ≤ 60 |
| triangles | **756** | ≤ 50,000 |
| pool | 0/0 (ยังไม่มี pool) | debris ≤ 500 |
| fps | 60 | 60 |
| ขนาด build | 552 KB (js 520 KB / gzip 132 KB) | แอป ≤ 40 MB |

เครื่องทดสอบ: headless Chromium + swiftshader ใน container **ที่ไม่มี GPU**
→ **ตัวเลข fps เชื่อไม่ได้** ส่วน draw calls / triangles / pool เชื่อได้ เพราะมาจาก
`renderer.info` ตรงๆ ไม่ได้ประมาณ · fps จริงต้องมาจากเครื่องของเจ้าของ (เหมือนเกมแรก)

draw call เดียวสำหรับบล็อกทั้งกริด = `InstancedMesh` ทำงานถูกต้อง

## เปลี่ยน tuning (วันที่ · ค่า · เหตุผล)

- **ยังไม่เปลี่ยนอะไรเลย** — ทุกค่าใน `src/config/tuning.ts` มาจาก CLAUDE.md §5 ตรงตัว
  และตรงกับ prototype v3 ทั้ง 12 ค่าที่ตรวจได้ (ดูด้านบน)
- ตั้งแต่นี้ไป test จะบังคับให้สองที่นี้ตรงกันเสมอ

## คำถามถึงเจ้าของโปรเจกต์

### 1. [บล็อก M1] `src/systems/` ซ้ำกับ `arcade-kit/` ที่แยกไว้แล้ว

CLAUDE.md §4 ให้เขียน `src/systems/ Input, Save, Ads, Iap, Leaderboard, Daily, Missions, Codex`
แต่เฟสที่แล้วเราเพิ่งแยกระบบพวกนี้ออกมาเป็น `arcade-kit/` **เพื่อจุดประสงค์นี้โดยตรง**
(*"ต่อไปเราก็ทำแค่ตัวเกมเพลย์ ส่วนระบบก็ใช้ตัวเดียวกันได้ แค่สร้าง ui ใหม่"*)

ตรวจแล้ว: `arcade-kit/core/` ไม่ import Phaser หรือ three เลย → ใช้กับเกม three.js ได้ทันที
มีครบ: Save (+Capacitor Preferences), Ads (cadence ตรง M7 พอดี), Iap, Leaderboard (+Supabase),
Missions, dailySeed · **ไม่มี**: Input, Codex (สองตัวนี้เป็นของ Shardfall จริงๆ)

M0 นี้ **ยังไม่ใช้ `@kit` เลยแม้แต่บรรทัดเดียว** (ต่อ alias ไว้ใน vite/tsconfig เฉยๆ ให้ไม่ต้องรื้อทีหลัง)

→ **ใช้ `@kit` (ผมแนะนำ) หรือเขียนใหม่ตาม §4 ตรงตัว?**
ถ้าใช้: `shardfall/` จะไม่ self-contained (ย้ายต้องยก `arcade-kit/` ไปด้วย) และต้องตั้ง
`gameId: 'shardfall'` ตอน `configureKit()` ไม่งั้นเซฟ/บอร์ดชนกับเกมแรก

### 2. คริสตัล — GDD ตั้งชื่อไว้ 20 แต่สเปกขอ 24 (บล็อก M4)

ขาด 4 ชื่อ · และมี 5 ตัวที่ §2 กับ §7.1 เขียนไม่ตรงกัน (มรกตเขียว/มรกต · อเมทิสต์ม่วง/อเมทิสต์ ·
แคลไซต์ส้ม/แคลไซต์ · ไข่มุกนาคา/ไข่มุก · ไพลินน้ำเงิน/ไพลิน) → ขอ 4 ชื่อที่ขาด + ตัดสินว่าใช้ชื่อไหน
(หรือให้ผมเสนอมาแล้วเลือก)

### 3. "สไตล์ 5" ไม่มีที่อยู่ใน §4

GDD §8.1 มีสไตล์ 5 แบบ = ตัวแปร gameplay ทั้งรอบ คนละอย่างกับ "ชุด/สกิน" ที่เป็นแค่รูป
แต่ §4 มีแค่ `config/skins.ts` → ผมจะเพิ่ม `config/styles.ts` ตอน M6 เว้นแต่อยากให้รวมใน `skins.ts`

### 4. ปืน cash shop ปลดล็อกด้วยคริสตัลได้ไหม

GDD §6 เขียน *"ซื้อขาด**หรือ**ปลดล็อกด้วยคริสตัลสะสมเยอะมาก"* · CLAUDE.md §1 บอกแค่ "ไม่ pay-to-win"
→ ผมจะทำทั้งสองทางตาม GDD เว้นแต่บอกเป็นอย่างอื่น (กระทบรูป `guns.ts` ตอน M4)

### 5. เวอร์ชัน three.js — **ล็อกไว้ที่ `0.185.1` แล้ว**

§2 เขียน "ล่าสุด stable" ผมล็อกเท่ากับ sky-climber เพื่อไม่ต้องจำสองเวอร์ชัน
สองเกมเป็นคนละ npm project มี `node_modules` แยกกัน ถ้าอยากให้เกมนี้ตามตัวล่าสุดจริงๆ บอกได้

### 6. ภาษาแรกที่เปิดครั้งแรก

ตอนนี้: **ไทยเสมอ** จนกว่าผู้เล่นจะกดเปลี่ยน (แล้วจำไว้)
ไม่ได้เดาจากภาษาเครื่อง เพราะ §1 บอกว่า `th` คือ default และปุ่มสลับอยู่บนหน้า Title อยู่แล้ว
(ผลพลอยได้: หน้าแรกไม่เปลี่ยนตามเครื่องที่รัน test)
→ ถ้าอยากให้เครื่องภาษาอังกฤษเปิดมาเป็น EN เลย บอกได้ แก้บรรทัดเดียว

### 7. dependency ที่เพิ่ม (ตาม §2 "ห้ามเพิ่มโดยไม่ถาม" — แจ้งให้ทราบ)

- `playwright` — **อยู่ในตาราง §2 แล้ว** ("Test: vitest + Playwright screenshot") ใช้ทำ `npm run smoke`
- `@types/node` — ไม่อยู่ในตาราง แต่เป็น type อย่างเดียว ไม่มีโค้ดลงไปในเกม
  (จำเป็นเพราะ test อ่าน CLAUDE.md ด้วย `node:fs`) ถ้าไม่โอเคบอกได้ ถอดได้

### 8. `appId` ของแอป · ที่อยู่ไฟล์ CI · ชื่อ tag

- `capacitor.config.ts` ใช้ `com.shardfall.game` เป็น **ค่าชั่วคราว** — ต้องได้ค่าจริงก่อน M8
  เพราะเปลี่ยนหลังอัปโหลดสโตร์แล้ว = ต้องตั้ง listing ใหม่
- workflow CI อยู่ที่ **root ของ repo** (`.github/workflows/shardfall-ci.yml`) เพราะ GitHub
  อ่าน workflow จากที่นั่นที่เดียว — กรอง path ไว้เฉพาะ `shardfall/**` แล้ว
  ย้ายเกมออกไป repo ใหม่เมื่อไร ต้องยกไฟล์นี้ไปด้วย
- tag ใช้ชื่อ **`shardfall-m0-done`** ไม่ใช่ `m0-done` เฉยๆ ตาม §7 เพราะ repo นี้มี 3 โปรเจกต์
  ถ้า sky-climber แท็ก milestone บ้างจะชนกันทันที (tag ใน git มีชื่อเดียวทั้ง repo)
- **tag ยังขึ้น GitHub ไม่ได้** — environment ที่ผมรันอยู่ push ได้เฉพาะ branch ที่กำหนดไว้
  (push tag โดน 403) tag จึงมีอยู่ในเครื่องผมเท่านั้น · commit อยู่บน branch เรียบร้อยแล้ว
  ถ้าอยากได้ tag บน GitHub: `git tag -a shardfall-m0-done <sha> && git push origin shardfall-m0-done`

### 9. เกณฑ์ "ผ่านงบ" อัตโนมัติ — ทำไปแล้วแบบอนุรักษ์นิยม

`npm run smoke` **fail ทันที** ถ้า draw calls > 60 หรือ triangles > 50,000 (อ่านจาก overlay จริง)
ส่วน fps วัดได้แต่ไม่ใช้ตัดสิน เพราะ container ไม่มี GPU → ถ้าอยากได้เกณฑ์อื่นบอกได้
