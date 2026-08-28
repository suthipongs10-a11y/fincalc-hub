# CLAUDE.md — ปีนฟ้า (Sky Climber)

> Single source of truth ของโปรเจกต์นี้ อ่านไฟล์นี้ทั้งหมดก่อนทำงานทุกครั้ง แล้วอ่าน `STATUS.md` เพื่อรู้ว่าตอนนี้อยู่ milestone ไหน
>
> **หมายเหตุ (Phase 4.3):** ระบบส่วนกลาง — เซฟ, รางวัลล็อกอิน, ภารกิจ, season pass,
> อันดับ, เพื่อน, แชร์, โฆษณา, IAP, synth เสียง, widget เมนู — **ย้ายออกไปอยู่
> `/arcade-kit/`** แล้ว เรียกผ่าน alias `@kit/*` เพื่อให้เกมถัดๆ ไปใช้ตัวเดียวกัน
> แปลว่า `sky-climber/` **ไม่ self-contained อีกต่อไป** ย้ายออกต้องเอา `arcade-kit/`
> ไปด้วย — เป็นการแลกโดยตั้งใจตามที่เจ้าของสั่งให้ทำเกมหลายเกมใช้ระบบร่วมกัน
> อ่านสัญญาว่า kit เป็นเจ้าของอะไร เกมต้องเตรียมอะไร ที่ `arcade-kit/README.md`
> ตารางทั้งหมดของเกมนี้อยู่ไฟล์เดียว: `src/config/meta.ts`
>
> **หมายเหตุที่ตั้งไฟล์ (เพิ่มโดยไม่กระทบเนื้อหาเดิม):** โปรเจกต์นี้อยู่ในโฟลเดอร์ `sky-climber/`
> ภายใน repo `fincalc-hub` **ชั่วคราว** เพราะยังสร้าง repo ใหม่ไม่ได้ — **ไม่เกี่ยวข้องกับ FinCalc Hub เลย**
> เมื่อทำงานในโปรเจกต์นี้ให้ยึด `sky-climber/CLAUDE.md` + `sky-climber/STATUS.md` เท่านั้น
> ห้ามใช้กฎจาก `/CLAUDE.md` ที่ root (นั่นคือของเว็บเครื่องคิดเลขการเงิน คนละโปรเจกต์)
> ทุก path ที่อ้างถึงในไฟล์นี้ (`src/`, `docs/`, `tests/` ฯลฯ) = relative จาก `sky-climber/`

## 1. เกมคืออะไร (ห้ามเปลี่ยนโดยไม่ได้รับอนุมัติ)

เกมมือถือแนวตั้ง กระโดดขึ้นด้านบนเรื่อยๆ ไม่มีที่สิ้นสุด (endless vertical platformer)
อ้างอิงฟีล: Adventure Island (ความกดดัน) + Jump King (ชาร์จกระโดด) + Mario (ศัตรู/power-up) + Icy Tower (ชนขอบจอเด้ง)

**การตัดสินใจที่ล็อกแล้ว**
- **เดินไม่ได้** มีแค่กระโดด — แตะค้าง = ชาร์จ, ปล่อย = กระโดด, แตะซีกซ้าย/ขวาจอ = ทิศทาง
- ตอนชาร์จโชว์เส้นประวิถีกระโดด (trajectory preview) — เป็น signature ของเกม ห้ามตัด
- ชนขอบจอ = เด้งกลับ (คูณความเร็ว 0.7)
- ลาวาไล่จากด้านล่าง เร็วขึ้นตามความสูง = เงื่อนไขจบเกมหลัก
- ตกจากแพลตฟอร์มไม่ตาย เสียแค่ความสูง
- แพลตฟอร์ม one-way (กระโดดทะลุจากล่างได้)
- เหยียบหัวศัตรู = เด้งสูง + คอมโบ, ชนข้าง = โดน
- ระบบพลัง SMB1: ตัวเล็ก → ใหญ่ (เห็ด) → มีพลัง (ไฟ/ขนนก) โดน 1 ครั้งกลับตัวเล็ก, ตัวเล็กโดน = เสียหัวใจ (3 หัวใจ)
- 1 นิ้วเล่นได้ทั้งเกม ไม่มีปุ่มเสมือนบนจอ
- ภาษาหลักในเกม: ไทย (รองรับ EN ผ่านไฟล์ i18n ตั้งแต่แรก)

**Prototype อ้างอิง:** `docs/prototype/sky-climber-demo.html` — ฟีลกระโดดของไฟล์นี้คือมาตรฐาน ถ้า port แล้วฟีลต่าง = บั๊ก

## 2. Tech Stack (ล็อก)

| ส่วน | เลือก | เหตุผล |
|---|---|---|
| Engine | Phaser 4 + TypeScript | มี scene/tween/audio/sprite ครบ, เจ้าของโปรเจกต์ใช้อยู่แล้ว |
| Build | Vite | เร็ว, PWA plugin |
| Mobile wrapper | Capacitor 6 (iOS + Android) | เว็บโค้ดเดียว ลงสองสโตร์ |
| Ads | `@capacitor-community/admob` (rewarded + interstitial) | ฟรี |
| Leaderboard/Auth | Supabase (free tier) — anonymous auth + ตาราง scores | ไม่มีค่าใช้จ่ายจนกว่าจะมีผู้เล่นเยอะ |
| Local save | Capacitor Preferences (fallback localStorage บนเว็บ) | |
| Art | Pixel art 16×16 / 32×32, Aseprite → spritesheet PNG+JSON | |
| Audio | Web Audio synth สำหรับ SFX (เหมือน prototype) + BGM ogg/m4a สั้นวนลูป | ไม่ซื้อ asset ก่อนพิสูจน์ตลาด |
| 3D (**ค่าเริ่มต้น**) | `three@0.185` — โหมดกราฟิก 3 มิติ | Phase 4.4–4.8 · **เจ้าของอนุมัติแล้ว** ทั้ง dep และการเป็นค่าเริ่มต้น · 2.5D ยังส่งอยู่ สลับได้ในตั้งค่า · โหลดแบบ dynamic import (main bundle ไม่โต) · กฎเรขาคณิตของ renderer คุมด้วย `npm run check:3d` |

ห้ามเพิ่ม dependency ที่ไม่อยู่ในตารางโดยไม่ถาม

## 3. โครงสร้างโปรเจกต์

```
sky-climber/
├── CLAUDE.md, STATUS.md, README.md
├── docs/
│   ├── prototype/sky-climber-demo.html
│   ├── GDD.md              # game design ละเอียด (ต่อยอดจาก §5)
│   └── STORE.md            # ข้อความ/สกรีนช็อต/ไอคอนสำหรับสโตร์
├── src/
│   ├── main.ts             # Phaser config, scale FIT portrait 360×640 logical
│   ├── config/
│   │   ├── tuning.ts       # ค่าฟิสิกส์/บาลานซ์ทั้งหมด (§4) — ที่เดียว
│   │   ├── biomes.ts
│   │   ├── items.ts
│   │   └── i18n/{th,en}.json
│   ├── scenes/ Boot, Preload, Title, Game, GameOver, Shop, Settings
│   ├── entities/ Player, Enemy, Platform, Item, Fireball, Lava
│   ├── systems/
│   │   ├── LevelGen.ts     # procedural + reachability guarantee
│   │   ├── Input.ts        # charge/release/direction, keyboard สำหรับ dev
│   │   ├── Camera.ts
│   │   ├── Score.ts        # ความสูง, คอมโบ, เหรียญ
│   │   ├── Save.ts
│   │   ├── Ads.ts          # wrapper — บนเว็บเป็น no-op
│   │   └── Leaderboard.ts  # wrapper Supabase
│   └── ui/ HUD, Buttons, Toast
├── public/assets/{sprites,audio,fonts}
├── tests/ levelgen.test.ts, physics.test.ts   (vitest)
├── android/ ios/            (Capacitor generate)
└── scripts/ bot-play.ts     # bot จำลองเล่นเพื่อทดสอบ reachability
```

## 4. ค่าฟิสิกส์ตั้งต้น (จาก prototype — ย้ายไป `tuning.ts` ห้าม hardcode ที่อื่น)

```ts
export const T = {
  W: 360, H: 640, PX_PER_M: 10,
  G: 1800,
  VY_MIN: 480, VY_MAX: 920,
  VX_MIN: 140, VX_MAX: 340,
  CHARGE_TIME: 0.75,
  STOMP_BOUNCE: 640,
  SPRING_MULT: 1.3,
  WALL_BOUNCE: 0.7,
  GLIDE_MAX_VY: 110,
  STAR_TIME: 8,
  INV_TIME: 1.6,
  LAVA_BASE: 22, LAVA_PER_M: 0.35, LAVA_MAX_BONUS: 70,
  LAVA_RUBBERBAND_GAP: 0.9,      // × H
  GEN: { dyMin: 60, dyMax: 130, dyDiffAdd: [60, 85], wMin: [120, 65], wMax: [170, 110],
         reachFactor: 0.80, reachPad: 20, diffMeters: 220 },
  SPAWN: { enemyBase: 0.12, enemyPerM: 1/250, enemyMax: 0.62, item: 0.13, fruit: 0.28, spring: 0.08, moving: 0.35 },
};
```

กฎ reachability: ทุกแพลตฟอร์มถัดไปต้องอยู่ในระยะที่ชาร์จเต็มไปถึงได้ (`reachDX(dy) * reachFactor - reachPad`) และ `dy < VY_MAX²/2G` เสมอ — มี unit test คุม

## 5. ขอบเขตตัวเต็ม (Scope)

**ต้องมี (v1.0 ส่งสโตร์)**
- Core loop ครบตาม prototype + 3 biome (ป่า / เหนือเมฆ / อวกาศ) + biome ที่ 4 "นรก/ใต้ดิน" กลับด้านสี
- ศัตรู 3 ชนิด/biome: เดินไปมา, กระโดด, บิน (ตัวบินเหยียบได้ยากกว่า)
- Power-up: เห็ด ไฟ ขนนก ดาว หัวใจ + สปริง + **กล่อง ?** (กระโดดชนจากล่างได้ไอเทม)
- เหรียญ: 100 เหรียญ = 1 หัวใจ, ใช้ซื้อสกิน
- Daily challenge: seed เดียวกันทั้งวัน มีอันดับแยก
- Leaderboard สูงสุดตลอดกาล + รายสัปดาห์ + daily
- Shop: สกินตัวละคร 8 ตัว (เหรียญ 6 ตัว, ดูโฆษณา/ซื้อ 2 ตัว) — ไม่มีสกินที่เพิ่มพลัง
- Revive ด้วย rewarded ad 1 ครั้ง/รอบ, interstitial ทุก 3 รอบที่จบ (ไม่โชว์ 2 รอบแรกของผู้เล่นใหม่)
- Tutorial 20 วินาทีแรก: มือชี้ + ข้อความ 3 ขั้น
- ตั้งค่า: เสียง, สั่น, ภาษา, ลบข้อมูล
- Save: best, เหรียญ, สกิน, สถิติ
- รองรับ notch/safe area, จอ 18:9–21:9

**ไม่ทำใน v1.0** (จดไว้ใน GDD เป็น v1.1+): multiplayer ghost, ท่อวาร์ป, boss, IAP นอกจากสกิน, season pass

## 6. Milestones (gated — จบ M แล้วต้อง commit + อัปเดต STATUS.md + รอเจ้าของอนุมัติก่อนขึ้น M ถัดไป)

| M | ชื่อ | Deliverable | Gate (ต้องผ่านทุกข้อ) |
|---|---|---|---|
| M0 | Scaffold | Vite + Phaser 4 + TS + vitest + Capacitor init, CI lint/test, `tuning.ts`, i18n loader | `npm run dev` เปิดจอ Title ได้, `npm test` ผ่าน |
| M1 | Port core | Player/Platform/Enemy/Lava/Input/Camera/LevelGen ตรง prototype 1:1 (กราฟิกกล่องสีไปก่อน) | เล่นบนมือถือจริงแล้ว **ฟีลเหมือน prototype**, bot-play 1,000 รอบไม่มีแพลตฟอร์มที่ไปไม่ถึง, 60fps บนมือถือกลางๆ |
| M2 | Power-ups & content | ไอเทมครบ, กล่อง ?, ศัตรู 3 ชนิด × 4 biome, สปริง, เหรียญ | ทุกไอเทมมี test, บาลานซ์: ผู้เล่นทั่วไปถึง 50m ภายใน 10 รอบ |
| M3 | Art & audio | สไปรต์จริงทั้งหมด, อนิเมชัน squash/stretch, พาร์ติเคิล, SFX, BGM ต่อ biome | ไม่มี placeholder เหลือ, ขนาด asset รวม < 15 MB |
| M4 | Meta | Shop/สกิน, Save, Daily challenge, Leaderboard (Supabase), Tutorial, Settings | ปิดแอปเปิดใหม่ข้อมูลอยู่ครบ, leaderboard ขึ้นภายใน 2 วิ |
| M5 | Monetize & polish | AdMob wrapper, revive, interstitial cadence, safe area, haptics, ตรวจ memory leak | เล่น 30 นาทีต่อเนื่อง memory ไม่โต, โฆษณาโชว์ถูกจังหวะบนเครื่องจริง |
| M6 | Store | Android AAB signed + iOS archive, ไอคอน/สกรีนช็อต/feature graphic, privacy policy URL, `docs/STORE.md` | อัปโหลด internal test ทั้งสองสโตร์ได้ |

ถ้างานใน M ไหนใหญ่เกิน 1 session ให้แตกเป็น M1a/M1b ใน STATUS.md แต่ gate เดิมคงไว้

## 7. กฎการทำงาน

- **อ่าน `STATUS.md` ก่อน, อัปเดตก่อนจบทุก session** (format ใน §8)
- ทำทีละ milestone ห้ามข้ามไปทำของ M ถัดไปแม้จะ "แค่นิดเดียว"
- ห้ามแก้ค่าใน `tuning.ts` โดยไม่จดเหตุผลใน STATUS.md — ฟีลเกมคือสินค้า
- ก่อนแตะ Input/Physics ให้รัน `docs/prototype` เทียบเสมอ
- ทุก system ใหม่ต้องมี test อย่างน้อย 1 ไฟล์ (LevelGen, physics, save, score)
- Commit เล็ก ข้อความ `M1: <สิ่งที่ทำ>` — จบ milestone แท็ก `m1-done`
- ห้ามใช้ชื่อ/ตัวละคร/เพลง/สไปรต์จาก Mario, Adventure Island หรือเกมลิขสิทธิ์ใดๆ — ใช้ได้แค่กลไก ตัวละครและศัตรูเป็นสัตว์/ธีมไทยของเราเอง
- ถ้าเจอทางเลือกด้าน design ที่ CLAUDE.md ไม่ครอบคลุม → เลือกทางที่ **ระบบน้อยกว่า** แล้วจดถามใน STATUS.md
- ตอบและเขียนเอกสารเป็นภาษาไทย โค้ด/comment เป็นอังกฤษ

## 8. STATUS.md format

```md
# STATUS
Milestone ปัจจุบัน: M1
สถานะ: กำลังทำ / รออนุมัติ / ติดปัญหา

## ทำเสร็จ session ล่าสุด
- ...

## ค้างอยู่ / ขั้นต่อไป
- ...

## เปลี่ยน tuning (วันที่ · ค่า · เหตุผล)
- ...

## คำถามถึงเจ้าของโปรเจกต์
- ...
```

## 9. คำสั่ง

```
npm run dev          # เว็บ dev server
npm test             # vitest
npm run bot          # scripts/bot-play.ts — จำลองเล่น N รอบ รายงาน reachability + ความสูงเฉลี่ย
npm run build        # Vite → dist/
npx cap sync         # copy dist → android/ios
npx cap run android  # รันบนเครื่องจริง
```

## 10. เริ่มต้น session แรก

1. อ่านไฟล์นี้ + `docs/prototype/sky-climber-demo.html` ทั้งไฟล์
2. สร้าง `STATUS.md` ตาม §8 ตั้ง Milestone = M0
3. สร้าง `docs/GDD.md` โดยขยาย §1 + §5 เป็นรายละเอียด (ศัตรูแต่ละตัว, ไอเทมแต่ละชิ้น, ตาราง biome) แล้วหยุดรอให้เจ้าของอ่านก่อนเริ่ม M0
