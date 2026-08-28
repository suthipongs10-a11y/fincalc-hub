# CLAUDE.md — PHI PUNCH (ตบซ้าย-ขวา)

> Single source of truth อ่านทั้งไฟล์ก่อนทำงานทุกครั้ง แล้วอ่าน `STATUS.md`
> รายละเอียด design อยู่ใน `docs/GDD.md` — ไฟล์นี้คือกฎ ขอบเขต stack ลำดับงาน

## 1. เกมคืออะไร

**Phi Punch** — นักมวยไทยไล่ผีที่งานวัด: ยืนกลาง ผีมาสองข้าง แตะซีกซ้าย = ตีซ้าย แตะซีกขวา = ตีขวา
แนว One Finger Death Punch + Punch-Out (บอสมี tell) + Kung Fu ธีมผีไทย/มวยไทย
ภาพ 3D low-poly flat-shaded (stack เดียวกับ Shardfall) แต่ **gameplay เป็น 1 มิติ (ระยะจากตัวผู้เล่น ±x)** — 3D คือวิธีวาด

**เสาหลัก 3 ข้อ** (ทุก PR ต้องรับใช้อย่างน้อย 1 ห้ามขัด)
1. ทุกแตะคือหมัด — โดน/ตีลม/ตีผิด ต้องรู้สึกต่างกันชัดเจนภายใน 50 ms
2. อ่านก่อนกด — ผีทุกชนิดบอกวิธีจัดการด้วยรูปร่าง+สี+เสียง ภายใน 0.5 วิ; บอสทุกท่ามี tell ≥ 0.4 วิ
3. มวยไทยคือจังหวะ — ดนตรีปี่มวย/กลองแขก/ฉิ่ง เร่งตามคอมโบ หมัดคือเสียงกลอง

**การตัดสินใจที่ล็อกแล้ว**
- ควบคุม: แตะซีก = ตี · กดค้าง ≥0.3 วิ = ท่าไม้ตาย (เมื่อเกจเต็ม) · ไม่มีปุ่มเสมือน ไม่มีการเดิน
- กรอบระยะตี 72 px · ตีลม = ค้าง 0.28 วิ + คอมโบขาด · ผีถึงตัว = -1 ♥ · หัวใจ 3
- ตัวละครเลือกเล่น 6 ตัว ต่างกันที่ "วิธีอ่านเกม" ไม่ต่างที่ความแรง (bot ผ่านด่าน 30 ±15% ทุกตัว)
- Speed governor อัตโนมัติ (ดี +6% / พลาด -6% ทุก 20 ตี)
- ไม่มี energy/timer · โฆษณา rewarded + interstitial ห่างๆ · IAP เฉพาะตัวละคร/สกิน/ตัดโฆษณา · สกิลทรีซื้อด้วยเงินไม่ได้
- 2 ภาษา th (default) / en ตั้งแต่ M0 ทุกข้อความผ่าน i18n
- ห้ามใช้ชื่อ/ตัวละคร/กราฟิก/เสียงจาก OFDP, Punch-Out, Kung Fu หรือเกมลิขสิทธิ์ใดๆ — ผีไทยเป็นของสาธารณะ ใช้ได้ แต่ออกแบบหน้าตาเอง
- ระวังความอ่อนไหวทางศาสนา: ไม่มีพระ/เณรเป็นตัวละครสู้ พระธุดงค์ปรากฏได้เฉพาะเป็น "ห้ามตี"

**Prototype อ้างอิงฟีล**: `docs/prototype/punch-lr-demo.html` — ระยะตี, การค้างตีลม, KNOCK, จังหวะ spawn คือมาตรฐาน · แนวทาง 3D: `docs/prototype/sky-climber-3d-demo.html`

## 2. Tech Stack (ล็อก)

| ส่วน | เลือก |
|---|---|
| Render | three.js + TypeScript (ไม่ใช้ game engine) |
| Build | Vite + vite-plugin-pwa |
| Mobile | Capacitor 6 |
| Ads | @capacitor-community/admob |
| Backend | Supabase free tier: anon auth, `scores`, `daily_seeds`, `profiles` (RLS ทุกตาราง) |
| Save | @capacitor/preferences (เว็บ fallback localStorage) |
| IAP | @capacitor-community/in-app-purchases (ตัดสินใจใน M6) |
| Audio | Web Audio synth (SFX + ดนตรีมวย layer-based ตาม GDD §6.1) — ไม่ใช้ไฟล์เพลงลิขสิทธิ์ |
| Art | primitive ในโค้ดก่อน → glTF low-poly (Blender) ใน M5 · ไม่ใช้ texture |
| Test | vitest (core) + Playwright (render smoke + perf) |

ห้ามเพิ่ม dependency นอกตารางโดยไม่ถาม · ถ้ามี repo Shardfall อยู่แล้ว ให้ copy `render/` และ `systems/` ที่ใช้ซ้ำได้มาเป็นจุดเริ่ม แต่ห้ามทำ shared package ข้าม repo (ยังไม่คุ้ม)

## 3. งบประสิทธิภาพ — วัดทุก milestone บน Android ราคาหมื่นต้นๆ

- 60 fps ตลอด (ยอม 45 ได้เฉพาะ finisher/บอสตาย ≤ 1 วิ)
- draw calls ≤ 50 · triangles ≤ 40k · ผีบนจอ ≤ 24 · เศษ ≤ 400 · particles ≤ 600
- ผี/เศษ/particle ทั้งหมด object pool · ไม่ allocate ใน update loop
- เงา DirectionalLight 1 ดวง shadow map ≤ 1024 · ปิดอัตโนมัติเมื่อ fps 3 วิแรก < 50
- pixelRatio ≤ 2 · antialias off มือถือ · กล้องมุมเดียว (มองหน้าตรง เอียงลงเล็กน้อย, punch-in ได้ ≤ 2%)
- **Input latency ≤ 1 เฟรม**: อ่าน pointerdown แล้วตอบใน update เดียวกัน ห้ามหน่วงผ่าน state machine
- แอป v1.0 ≤ 35 MB · `?debug=1` โชว์ fps/draw calls/tris/pools/latency

## 4. โครงสร้างโปรเจกต์

```
phipunch/
├── CLAUDE.md, STATUS.md, README.md
├── docs/ GDD.md · prototype/punch-lr-demo.html · prototype/sky-climber-3d-demo.html · STORE.md
├── src/
│   ├── main.ts
│   ├── config/ tuning.ts · characters.ts (6) · enemies.ts (24) · bosses.ts (5) · stages.ts (6×5) · boons.ts (บุญ 8) · skills.ts · weapons.ts · skins.ts
│   ├── i18n/ th.json en.json index.ts
│   ├── core/            # gameplay 1D ล้วน — ห้าม import three
│   │   ├── Arena.ts     # ผู้เล่นกลาง, ระยะ ±x, กรอบตี
│   │   ├── Spawner.ts   # คลื่นผีตามด่าน + seed + speed governor
│   │   ├── Enemy.ts, Projectile.ts, Duel.ts, Boss.ts (tell/phase state machine)
│   │   ├── Player.ts    # ตี/ค้าง/ไม้ตาย/อาวุธ 3 ครั้ง
│   │   ├── Combo.ts, Boon.ts, Run.ts, Rng.ts
│   ├── render/          # three.js: Scene, Camera (punch-in), Lights, ActorRenderer (pool), DissolveFx (สลายผีต่อชนิด), Juice (hit-stop/shake/slow-mo/flash), Fx
│   ├── audio/ Synth.ts · MuayBand.ts (layer ฉิ่ง/กลองแขก/ปี่/ฉาบ ตาม BPM) · Sfx.ts
│   ├── systems/ Input.ts · Save.ts · Ads.ts · Iap.ts · Leaderboard.ts · Daily.ts · Missions.ts · Codex.ts · SkillTree.ts
│   ├── ui/              # HTML overlay: Hud, Title, CharacterSelect, StageSelect, Pause, Result, Shop, Codex, Settings
│   └── styles/
├── public/assets/{models,audio,fonts,icons}
├── tests/ arena, spawner, duel, boss-tells, combo, governor, i18n-keys
├── scripts/ bot-play.ts   # bot 6 ตัวละคร × N รอบ: อัตราผ่านด่าน, คอมโบเฉลี่ย, ความยาว duel
├── supabase/ schema.sql policies.sql
└── android/ ios/
```

**กฎเด็ดขาด**: `src/core/` ต้องรัน test ได้โดยไม่มี DOM/three

## 5. `tuning.ts` ตั้งต้น (จาก prototype)

```ts
export const T = {
  RANGE: 72, KNOCK: 34, MISS_STUN: 0.28, HOLD_ULT: 0.3,
  HEARTS: 3, INV_TIME: 1.0, HIT_FLASH: 0.3,
  SPAWN: { base: 1.15, min: 0.35, diffK: 0.8, jitter: [0.7, 1.3], sameSideGuard: 0.35 },
  ENEMY_SPD: { base: 60, perDiff: 95 },
  GOVERNOR: { window: 20, up: 0.06, down: 0.06, missUp: 1, missDown: 3 },
  COMBO: { mult: { 10: 2, 25: 3, 50: 4 }, finisherEvery: 10 },
  MUSIC: { bpmBase: 90, bpmPerCombo: 1.2, bpmMax: 160, layers: { drum: 5, pi: 15, cymbal: 30 } },
  BOSS: { tellMin: 0.4, answerWindow: 0.25 },
  PROJECTILE: { parryWindow: 0.15 },
  JUICE: { hitStopMs: { hit: 40, finisher: 100, boss: 150 }, punchIn: 0.02, shake: [0, 0.15, 0.35], slowMoS: 0.3, debrisMin: 6 },
  BUDGET: { drawCalls: 50, tris: 40000, enemies: 24, debris: 400, particles: 600 },
};
```

## 6. Milestones (gated — commit + tag + STATUS.md + รออนุมัติ)

| M | ชื่อ | Deliverable | Gate |
|---|---|---|---|
| M0 | Scaffold | Vite+TS+three+vitest+Capacitor, i18n th/en, tuning.ts, `?debug=1`, CI | Title 2 ภาษา, `npm test` ผ่าน |
| M1 | Core port | `core/` ครบตาม prototype (arena, spawner, ผี 6 ชนิดแรก, ตีลม/ค้าง, คอมโบ) + render 3D กล่องสี pool | มือถือจริงฟีลเหมือน prototype, input latency ≤ 1 เฟรม (วัด), 60fps |
| M2 | Juice & band | hit-stop/punch-in/shake/slow-mo, สลายผีต่อชนิด, finisher ทุก 10, ดนตรีมวย layer เร่งตามคอมโบ, speed governor | เช็กลิสต์ GDD §6.5 ครบ, เพลงเร่ง-หล่นตามคอมโบได้ยินชัด, governor ทำงานตาม test |
| M3 | Roster | ผี 24 (รวม Duel, ปาของ/ปัดกลับ, อาวุธ 3 ครั้ง, หมอ, ล่อ, เกราะ), ตัวละคร 6 + ท่าไม้ตาย | bot 6 ตัวละครผ่านด่าน 30 ±15%, ทุกผีอ่านออกใน 0.5 วิ (playtest 5 คน) |
| M4 | Bosses & stages | บอส 5 (tell/phase), ฉาก 6, ด่าน 30, ดาว 3 ดวง, บุญ 8 + สกิลทรี | บอสทุกท่า tell ≥ 0.4 / window ≥ 0.25 (test), ผู้เล่นใหม่ผ่านด่าน 5 ใน 3 ครั้ง |
| M5 | Art & audio | glTF ทุกตัว, สกิน 18, ฉากหลัง 6, อนิเมชันหมัดสุ่ม ≥4 ต่อตัวละคร | ไม่มี placeholder, tris ≤ 40k, แอป ≤ 35 MB |
| M6 | Meta & online | Save, โหมด 3 (เรื่อง/Survival/Daily), leaderboard Supabase, ภารกิจ, สมุดผี, Settings, Tutorial 30 วิ | ข้อมูลอยู่ครบหลังปิดแอป, leaderboard ≤ 2 วิ, seed เดียวกัน = คลื่นเดียวกัน |
| M7 | Monetize & polish | AdMob, IAP, safe area, haptics ต่อหมัด, memory soak 30 นาที | โฆษณาถูกจังหวะ, IAP sandbox ผ่าน, memory ไม่โต |
| M8 | Store | AAB + iOS archive, สกรีนช็อต/ไอคอน 2 ภาษา, privacy policy, internal test | อัปโหลดทั้งสองสโตร์สำเร็จ |

## 7. กฎการทำงาน

- อ่าน/อัปเดต `STATUS.md` ทุก session (format §8) · ทีละ milestone ห้ามข้าม
- แก้ `tuning.ts` ต้องจดเหตุผล · ก่อนแตะ `core/Arena.ts` หรือ `Input.ts` เปิด prototype เทียบ
- ผีใหม่ทุกตัวต้องมี: รูปร่างต่าง + สี + เสียงเข้าฉาก + เอฟเฟกต์สลาย + test พฤติกรรม — ขาดข้อใดห้าม merge
- บอสใหม่ต้องมี test ยืนยัน tell/window ตาม T.BOSS
- วัด `?debug=1` ทุกครั้งที่เพิ่มของบนจอ เกินงบ = แก้ก่อน
- Commit `M2: <สิ่งที่ทำ>` · จบ milestone tag `m2-done`
- ทางเลือก design นอก GDD → เลือกระบบน้อยกว่า แล้วจดถามใน STATUS.md
- เอกสารไทย · โค้ด/comment/commit อังกฤษ · ข้อความในเกมผ่าน i18n เท่านั้น

## 8. STATUS.md format

```md
# STATUS
Milestone ปัจจุบัน: M1
สถานะ: กำลังทำ / รออนุมัติ / ติดปัญหา
## ทำเสร็จ session ล่าสุด
## ค้างอยู่ / ขั้นต่อไป
## ตัวเลข perf ล่าสุด (เครื่อง · fps · draw calls · tris · latency)
## เปลี่ยน tuning (วันที่ · ค่า · เหตุผล)
## คำถามถึงเจ้าของโปรเจกต์
```

## 9. คำสั่ง

```
npm run dev · npm test · npm run bot · npm run build · npx cap sync · npx cap run android · npm run perf
```

## 10. เริ่มต้น session แรก

1. อ่านไฟล์นี้ + `docs/GDD.md` + `docs/prototype/punch-lr-demo.html` ทั้งไฟล์
2. สร้าง `STATUS.md` (Milestone = M0)
3. สร้าง `docs/ARCH.md`: การแยก `core/` (1D logic) กับ `render/` (three), flow 1 เฟรม, และวิธีวัด input latency
4. หยุดรอเจ้าของอ่าน ARCH.md ก่อนเริ่ม M0
