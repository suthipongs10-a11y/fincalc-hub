# ARCH — Shardfall

> เอกสารสั้นตาม CLAUDE.md §10.3 · **เจ้าของอ่านและอนุมัติไฟล์นี้ก่อน จึงเริ่ม M0**
> เขียนจาก CLAUDE.md อย่างเดียว เพราะ `docs/GDD.md` และ prototype ยังไม่มีในโปรเจกต์
> (ดู "คำถามถึงเจ้าของ" ใน `STATUS.md`)

## 1. เส้นแบ่งเดียวที่สำคัญที่สุด

```
src/core/    ← กฎเกมทั้งหมด · TypeScript ล้วน · ห้าม import three / DOM / window
src/render/  ← three.js ล้วน · อ่าน core แล้ววาด · ห้าม core อ่านกลับ
```

ทิศทางเป็นทางเดียวเสมอ: **render รู้จัก core ได้ · core ไม่รู้ว่า render มีอยู่**

### ทำไมต้องเข้มขนาดนี้

ไม่ใช่เรื่องความสวยงามของโค้ด — CLAUDE.md บังคับสามอย่างที่**เป็นไปไม่ได้เลย**ถ้าเส้นนี้รั่ว:

| ข้อบังคับ | ทำไมต้องมี core ที่ pure |
|---|---|
| `npm run bot` เล่น 1,000 รอบ (§9) | ต้องรันได้ใน node ที่ไม่มี canvas — ถ้า core แตะ three จะรันไม่ได้เลย |
| Daily Dive: seed เดียวกัน = ด่านเดียวกันทุกเครื่อง (gate M6) | ผลลัพธ์ต้องขึ้นกับ seed อย่างเดียว ห้ามขึ้นกับ fps หรือความละเอียดจอ |
| ทุกไฟล์ใน `core/` ต้องมี test (§7) | vitest ต้องเรียกได้โดยไม่ต้อง mock WebGL |

**บทเรียนจาก sky-climber:** กฎข้อเดียวกันนี้คือเหตุผลที่เกมแรกเปลี่ยนจาก 2.5D เป็น 3 มิติได้
โดยแก้โค้ดเกม **1 บรรทัด** และเทสต์ 159 ตัวกับ bot gate ให้ตัวเลขเท่าเดิมเป๊ะ
ถ้ากฎเกมปนอยู่กับการวาด การเปลี่ยนนั้นจะเป็นการเขียนเกมใหม่

## 2. Grid คือความจริง 3D คือภาพ

CLAUDE.md §1: *"gameplay เป็น 2D grid (x,y) 100% — 3D คือวิธีวาดเท่านั้น"*

- ความจริงคือ `Grid` (`Map<row, Uint8Array>`) + ตัวเลข x,y ต่อเนื่องของ actor
- การชนคือ AABB เทียบกับ grid — **ไม่มี raycast ไม่มี physics engine ไม่มีการอ่านตำแหน่ง mesh**
- `render/` แปลง (col,row) → ตำแหน่ง 3 มิติ **ทางเดียว** ไม่มีการแปลงกลับ

> **กฎที่ได้จากเกมแรกโดยตรง:** อะไรก็ตามที่ผู้เล่นต้องเอามาเทียบกัน — ตัวละคร บล็อก
> ศัตรู เส้นเล็ง — ต้องวาดบน**ระนาบเล่นระนาบเดียว** และระนาบนั้นต้องฉาย 1:1 กับหน่วยของ grid
> ใน sky-climber การขยับของเข้าหากล้องแค่ 26–46 หน่วยเพื่อชนะ z-fight ทำให้ผู้เล่นรู้สึกว่า
> "กระโดดไม่ถึงเส้น" และแพลตฟอร์มถูกวาดเหลื่อมไปครึ่งความกว้างจนตกทะลุพื้นที่ดูแข็ง
> → Shardfall จะมี `npm run check:3d` แบบเดียวกันตั้งแต่ M1 ไม่ใช่ไปตามแก้ทีหลัง

## 3. Flow ของ 1 เฟรม

```
requestAnimationFrame(dt)
│
├─ 1. Input.ts (render side)  อ่านนิ้ว/คีย์ → InputState { holdShoot, dirX }
│                             โซนตาย 36–64% ตัดสินที่นี่ · ไม่มีปุ่มเสมือน
│
├─ 2. Run.step(dt, input)     ← core/ ทั้งหมด · fixed timestep
│      water.rise → player physics vs grid → bullets → enemies
│      → การชน → combo/score → zone
│      คืน events[] : SHATTER, HIT, PICKUP, HURT, COMBO, ZONE, DEATH ...
│
├─ 3. render อ่าน state + events
│      BlockRenderer   sync เฉพาะ instance ของแถวที่เปลี่ยน
│      DebrisRenderer  spawn เศษจาก SHATTER  (ฟิสิกส์เศษอยู่ฝั่งนี้ ดู §4)
│      ActorRenderer   ย้าย mesh ตาม state (pool)
│      Juice           hit-stop / shake / flash / slow-mo จาก events
│      Fx              particles, glow
│      Camera          follow
│
├─ 4. Sfx.play(events)        เสียงอ่าน events ชุดเดียวกับภาพ → ไม่มีทางหลุดจังหวะกัน
│
└─ 5. renderer.render(scene, camera)
```

**core คุยกับข้างนอกด้วย events อย่างเดียว** ไม่เรียก render ตรงๆ
เป็นรูปแบบเดียวกับ `SimEvent` ใน sky-climber ซึ่งพิสูจน์แล้วว่ารองรับการเปลี่ยน renderer ทั้งตัว

### Fixed timestep

`Run.step` เดินด้วย timestep คงที่ พร้อม accumulator และ interpolation ตอนวาด
เพราะ **determinism ที่ Daily Dive ต้องการ** จะพังทันทีถ้าฟิสิกส์เดินตาม dt ของจอ
(เครื่อง 120 Hz กับ 60 Hz จะได้ด่านคนละแบบจาก seed เดียวกัน)
CLAUDE.md ไม่ได้ระบุความถี่ไว้ — **เสนอ 120 Hz** ตามที่ใช้ใน sky-climber แล้วได้ผล จดถามไว้ใน STATUS.md

## 4. เศษ (debris) — จุดที่ต้องระวังที่สุด

CLAUDE.md §4 วางไว้สองที่ ซึ่งอ่านเผินๆ เหมือนขัดกัน:
`core/Debris.ts (logic only)` และ `render/DebrisRenderer.ts (ฟิสิกส์เศษ client-side only)`

แยกให้ชัดแบบนี้:

| | core/Debris.ts | render/DebrisRenderer.ts |
|---|---|---|
| ตอบคำถาม | บล็อกนี้แตกเป็น**กี่ชิ้น สีอะไร ชนิดไหน** | ชิ้นนั้น**ลอยไปทางไหน หมุนยังไง ตกที่ไหน** |
| กระทบ gameplay | ใช่ (จำนวนชิ้นมาจาก material + seed) | **ไม่** |
| ต้อง deterministic | ใช่ | ไม่ต้อง |

**เศษต้องไม่มีผลต่อ gameplay เด็ดขาด** — ถ้าเศษไปชนอะไรได้ หรือจำนวนเศษบนจอไปเปลี่ยนผลของรอบ
Daily Dive จะพังทันที เพราะเครื่องที่ตัดเศษทิ้งเพื่อรักษา fps (งบ 500 ชิ้น §3) จะเล่นได้คนละผลลัพธ์

นี่คือสิ่งที่ทำให้ **เสาหลักข้อ 1 "แตกแล้วสะใจ" ปลอดภัย**: จะเพิ่มเศษ เพิ่มอนุภาค เพิ่มแสง
ได้เต็มที่เท่าที่งบ §3 ไหว โดยไม่มีทางไปแตะความยุติธรรมของเกม

## 5. เสียง

`audio/` อ่าน events ชุดเดียวกับ render (ขั้นที่ 4) ไม่ได้ผูกกับ core
เสียง 2 ชั้นตาม §7 (แตก + หาง) เป็นเรื่องของ `Sfx.ts` ล้วน — core แค่บอกว่า "บล็อกชนิดนี้แตก"

## 6. ระบบร่วมกับเกมอื่น (`arcade-kit`)

`arcade-kit/core/` **ไม่พึ่ง Phaser หรือ three เลย — ตรวจแล้ว** จึงใช้กับเกมนี้ได้ทันที
และมีของที่ CLAUDE.md §4 สั่งให้เขียนใหม่อยู่แล้ว: save, ads, iap, leaderboard (+supabase),
missions, rewards, pass, friends, social, storage (มี Capacitor Preferences fallback แล้ว),
rng (มี dailySeed แล้ว), time

เหลือที่เป็นของ Shardfall จริงๆ ใน `src/systems/` แค่ **`Input.ts`** กับ **`Codex.ts`**

**นี่เป็นข้อเสนอ ยังไม่ได้ทำ** — เป็นคำถามข้อ 2 ใน STATUS.md

## 7. สิ่งที่เอกสารนี้ยัง**ไม่ได้**ตัดสิน

- ค่าฟิสิกส์ทุกตัว — อยู่ใน `tuning.ts` (§5) ที่เดียว ห้าม hardcode ที่อื่น
- รูปทรง/สี/โมเดล — เป็นเรื่องของ M1+ และ `config/`
- โครง UI — HTML overlay ตาม §4 ไม่วาดใน three
