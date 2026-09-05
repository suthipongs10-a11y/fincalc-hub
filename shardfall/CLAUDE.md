# CLAUDE.md — SHARDFALL (ขุดลง)

> Single source of truth ของโปรเจกต์นี้ อ่านทั้งไฟล์ก่อนทำงานทุกครั้ง แล้วอ่าน `STATUS.md` เพื่อรู้ว่าอยู่ milestone ไหน
> รายละเอียด design ทั้งหมดอยู่ใน `docs/GDD.md` — ไฟล์นี้คือกฎ ขอบเขต และลำดับงาน ไม่ใช่ที่อธิบาย design ซ้ำ

## 1. เกมคืออะไร

**Shardfall** — เกมมือถือแนวตั้ง ตกลงเหวไม่มีที่สิ้นสุด ยิงรองเท้าปืนลงใต้เท้าเพื่อขุดดิน ทุบหิน แตกคริสตัล เหยียบศัตรู หนีน้ำที่ไล่จากด้านบน
ธีม: **อินเตอร์ แนวเครื่องจักรขุดเจาะ** — คนขุดที่ตกลงไปในปล่อง ลึกลงไปเจอถ้ำ เหมืองร้าง น้ำแข็ง ใต้น้ำ ลาวา แล้วต่อด้วยชั้นคริสตัล 6 ชั้น
(เดิมเป็น "ธีมไทย: ชาวนา…" — เจ้าของเปลี่ยนเอง 2026-08-30: *"ไม่เอาแนวไทยครับ ไม่จำเป็น เอาแนวอินเตอร์ เท่ๆ จะดีกว่า แนวคนไทย"*
ของที่ขี่ได้จึงเป็น **ยาน/รถขุดเจาะ** ไม่ใช่สัตว์ · **ภาษาในเกมยังเป็น th/en เหมือนเดิม** ธีมกับภาษาเป็นคนละเรื่อง)
ภาพ 3D low-poly flat-shaded แต่ **gameplay เป็น 2D grid (x,y) 100%** — 3D คือวิธีวาดเท่านั้น

**เสาหลัก 3 ข้อ (ทุก PR ต้องรับใช้อย่างน้อย 1 ข้อ ห้ามขัด)**
1. แตกแล้วสะใจ — ทุกวัตถุที่ยิงต้องมีเศษ 3D จริง แสง เสียง สั่น ตามสเปก GDD §3.2
2. นิ้วเดียว ตัดสินใจต่อเนื่อง — ไม่มีปุ่มเสมือน ไม่มีการยิงข้าง
3. ลึกแค่ไหนก็มีของใหม่ — biome / วัตถุ / คริสตัล / ศัตรู / ปืน

**การตัดสินใจที่ล็อกแล้ว**
- ควบคุม: แตะบนพื้น = กระโดด · แตะค้างกลางอากาศ = ยิงลง (ตกช้า) · ปล่อย = ตกเร็ว · ซีกซ้าย/ขวาจอ = เลื่อน กลางจอ (36–64%) = นิ่ง
- เด้งขึ้นตอนเริ่มยิง (SHOOT_KICK) ได้ **1 ครั้งต่อการลอย** รีเซ็ตเมื่อแตะพื้น/เหยียบ — ห้ามให้กดรัวแล้วลอย
- กระสุนเติมเมื่อแตะพื้น / เหยียบศัตรู / เหยียบวัตถุเด้งได้ — ยิงวัตถุแตกแล้วเหยียบไม่ได้
- คอมโบ 8/15/25 = คริสตัล / +1 กระสุนสูงสุด / +1 หัวใจ
- หัวใจเริ่ม 3 สูงสุด 10 (เดิม 6 — ขยายเพราะ bot จบ 918/1000 รอบด้วยหัวใจหมด ดู STATUS) · น้ำไล่จากบน rubber-band
- Endless แบ่งโซนละ ~120 m คั่นด้วยห้องพัก (ร้าน + เลือกอัปเกรด 1/3)
- **บอส**: 3 ตัวแรกที่โซน 1/3/5 (หนีเข้าห้องพักได้) แล้ว**ทุก 5 โซนตั้งแต่โซน 10** วน 4 ตัว
  (กิเลน → โกเลม → มังกร → หุ่นยนต์) · 4 ตัวนี้**ไม่หายตอนเข้าห้องพัก มันรอแล้วตามลงมาพร้อมเลือดเดิม**
- **บอสทุกตัวต้องอยู่ใต้ผู้เล่น** — ปืนยิงลงอย่างเดียว บอสที่ลอยเหนือหัวคือบอสที่ยิงไม่ได้ (วัดแล้ว: ฆ่าได้ 0/60)
- **บอสลึก 4 ตัวมีเกราะ ยิงเข้าเฉพาะตอนมันลงมือ** (`Boss.openT`) — ตั้งท่า = ปิด · ลงมือ + `recover` = เปิด
  เหตุผล: บอสที่ยืนใต้ปืนที่ยิงลงอย่างเดียวคือ**เป้านิ่ง** ไม่ใช่การต่อสู้ (วัดแล้ว: ตายใน 1.6–3.0 วิ ·
  เพิ่มเลือด 2 เท่าขยับอัตราฆ่าจาก 98% เป็น 98%) · **เลเวอร์ของบอสคือเกราะกับจังหวะ ไม่ใช่เลือด**
- **ท่าของบอสต้องมี "ที่ปลอดภัย" เสมอ และที่นั้นต้องเป็นที่ที่ยิงมันได้** — ปืนยิงลง จึงต้องยืนเหนือมัน
  (พัดไฟมังกรจึงมีช่องตรงกลาง · กิเลนพุ่งข้างเดียว · หมัดโกเลมผ่าพื้นไม่ใช่ตัวเรา)
- **สภาพปล่องเปลี่ยนทุกรอบโลก** (`lapRule`) — ทั้งปล่องอยู่ใต้กฎเดียวกันทั้งรอบ สลับ 4 แบบ
  ห้ามใส่ `regrowing`/`gusty` เข้าลิสต์นี้ (ปิดช่องลง / เคยทำเกมตัน)
- 6 biome ใน v1.0 ตามลำดับ: ไร่นา → หินปูน → เหมืองร้าง → น้ำแข็ง → ใต้น้ำ → ลาวา (biome 7–8 = v1.1)
- คริสตัลซื้อด้วยเงินจริงได้ แต่ใช้ได้เฉพาะสกิน/ชุด/continue — **ห้ามซื้ออัปเกรดถาวรด้วยเงิน**
- ปืน cash shop แรงเท่าปืนฟรี ต่างที่สไตล์/เอฟเฟกต์ — ไม่ pay-to-win
- 2 ภาษาตั้งแต่ commit แรก: `th` (default) และ `en` — ทุกข้อความผ่าน i18n ห้าม hardcode string ใน UI
- ห้ามใช้ชื่อ/ตัวละคร/กราฟิก/เสียงจาก Downwell, Mario, SteamWorld หรือเกมลิขสิทธิ์ใดๆ — ใช้ได้แค่กลไก

**Prototype อ้างอิงฟีล**: `docs/prototype/dig-down-v3.html` (2D, ฟีลมาตรฐาน) และ `docs/prototype/sky-climber-3d-demo.html` (แนวทาง 3D render) — port แล้วฟีลต่างจาก v3 ถือเป็นบั๊ก

## 2. Tech Stack (ล็อก — ห้ามเพิ่ม dependency นอกตารางโดยไม่ถาม)

| ส่วน | เลือก | หมายเหตุ |
|---|---|---|
| Render | three.js (ล่าสุด stable) + TypeScript | ไม่ใช้ game engine |
| Build | Vite + vite-plugin-pwa | เว็บใช้ทดสอบ/แชร์คลิป |
| Mobile | Capacitor 6 (Android + iOS) | โค้ดเดียว |
| Ads | @capacitor-community/admob | rewarded + interstitial |
| Backend | Supabase (free tier): anon auth, ตาราง `scores`, `daily_seeds`, `profiles` | RLS เปิดทุกตาราง |
| Save | @capacitor/preferences (เว็บ fallback localStorage) | JSON version-ed |
| IAP | @capacitor-community/in-app-purchases (หรือ RevenueCat ถ้าฟรี tier พอ) | ตัดสินใจใน M6 |
| Audio | Web Audio synth สำหรับ SFX (แบบ prototype) + BGM ogg/m4a สั้นต่อ biome | ไม่ซื้อ asset ก่อนพิสูจน์ตลาด |
| Art | โมเดลประกอบจาก primitive ในโค้ดก่อน → glTF low-poly (Blender) ทีละตัวใน M5 | ไม่มี texture ใช้สี material |
| Test | vitest (logic) + Playwright screenshot (render smoke) | |
| i18n | ไฟล์ `src/i18n/{th,en}.json` + helper `t(key)` | |

## 3. งบประสิทธิภาพ (Performance Budget) — วัดทุก milestone บน Android ราคาหมื่นต้นๆ

- 60 fps ตลอด (ยอมตก 45 ได้เฉพาะตอนบอสตาย/ระเบิดลูกโซ่ ไม่เกิน 1 วิ)
- draw calls ≤ 60 · triangles บนจอ ≤ 50k · เศษ (debris) บนจอ ≤ 500 · particles ≤ 800
- **บล็อกทุกก้อนใน InstancedMesh ต่อวัสดุ** (ห้ามสร้าง Mesh ต่อบล็อก) · เศษ = InstancedMesh pool · ศัตรู/ไอเทม = object pool
- เงา: DirectionalLight 1 ดวง shadow map ≤ 1024 ครอบเฉพาะรอบผู้เล่น · ปิดอัตโนมัติเมื่อ fps เฉลี่ย 3 วิแรก < 50
- pixelRatio ≤ 2 · antialias off บนมือถือ · กล้องมุมเดียวล็อก (perspective เอียงลงเล็กน้อย ไม่หมุนอิสระ)
- แถวที่พ้นจอ +2 ชั้น ถอดออกจาก instance ทันที · ไม่ allocate object ใน update loop (ใช้ pool/scratch vector)
- ขนาดแอป v1.0 ≤ 40 MB
- มี `?debug=1` โชว์ fps / draw calls / triangles / pool usage ตลอดการพัฒนา

## 4. โครงสร้างโปรเจกต์

```
shardfall/
├── CLAUDE.md, STATUS.md, README.md
├── docs/
│   ├── GDD.md                  # design ทั้งหมด (จาก dig-down-GDD.md)
│   ├── prototype/              # dig-down-v3.html, sky-climber-3d-demo.html
│   └── STORE.md                # ข้อความสโตร์ 2 ภาษา, สกรีนช็อต, ไอคอน
├── src/
│   ├── main.ts                 # bootstrap, resize, loop
│   ├── config/
│   │   ├── tuning.ts           # ค่าฟิสิกส์/บาลานซ์ทั้งหมด (§5) — ที่เดียว
│   │   ├── materials.ts        # บล็อกทุกชนิด: hp, สี, debris, sound, drop
│   │   ├── crystals.ts         # คริสตัล 24 ชนิด + 6 พิเศษ
│   │   ├── biomes.ts           # 6 biome: palette, material set, enemy set, กติกาพิเศษ
│   │   ├── enemies.ts          # 30 ตัว: role, hp, speed, behavior id
│   │   ├── guns.ts             # 12 กระบอก
│   │   ├── items.ts            # power-up ในรอบ + อัปเกรดท้ายโซน + ตารางดรอป
│   │   └── skins.ts            # ชุด 8
│   ├── i18n/ th.json, en.json, index.ts
│   ├── core/                   # gameplay 2D ล้วน — ห้าม import three ในโฟลเดอร์นี้
│   │   ├── Grid.ts             # tile map (Map<row, Uint8Array>), solidAt, setTile
│   │   ├── LevelGen.ts         # procedural ชั้น/ก้อนใหญ่/vein/?/ซ่อน + reachability
│   │   ├── Physics.ts          # AABB vs grid, gravity, hover
│   │   ├── Player.ts, Enemy.ts, Bullet.ts, Debris.ts (logic only), Water.ts
│   │   ├── Combo.ts, Score.ts, Run.ts (state ของ 1 รอบ), Zone.ts (ห้องพัก/ร้าน/อัปเกรด)
│   │   └── Rng.ts              # seeded (daily seed)
│   ├── render/                 # three.js เท่านั้น อ่าน core แล้ววาด
│   │   ├── Scene.ts, Camera.ts, Lights.ts
│   │   ├── BlockRenderer.ts    # InstancedMesh ต่อ material
│   │   ├── DebrisRenderer.ts   # instanced pool + ฟิสิกส์เศษ (client-side only)
│   │   ├── Juice.ts            # hit-stop, shake, flash, slow-mo, ring
│   │   ├── ActorRenderer.ts    # player/enemy/item meshes + pool
│   │   └── Fx.ts               # particles, trails, crystal glow
│   ├── audio/ Synth.ts, Sfx.ts, Music.ts
│   ├── systems/ Input.ts, Save.ts, Ads.ts, Iap.ts, Leaderboard.ts, Daily.ts, Missions.ts, Codex.ts
│   ├── ui/                     # HTML overlay (ไม่วาด UI ใน three): Hud, Title, Pause, Shop, Upgrade, GameOver, Codex, Settings, Calibrate
│   └── styles/
├── public/assets/{models,audio,fonts,icons}
├── tests/ levelgen, physics, combo, drops, i18n-keys (ทุก key มีทั้ง th/en)
├── scripts/ bot-play.ts        # จำลองเล่น N รอบ: reachability + ความลึกเฉลี่ย + ดรอป rate
├── supabase/ schema.sql, policies.sql
└── android/ ios/
```

**กฎเด็ดขาด**: `src/core/` ต้องรัน test ได้โดยไม่มี DOM/three (pure TS) — นี่คือสิ่งที่ทำให้ bot-play และ daily seed ทำงานได้

## 5. ค่าตั้งต้น `tuning.ts` (จาก prototype v3 — ห้าม hardcode ที่อื่น)

```ts
export const T = {
  W: 360, H: 640, TILE: 24, COLS: 15, PX_PER_M: 10,
  G: 1700, FALL_MAX: 760, HOVER_VY: 70, SHOOT_KICK: -170, JUMP_VY: -430,
  MOVE_SPD: 190, MOVE_DEAD_ZONE: [0.36, 0.64],
  STOMP_BOUNCE: 420, INV_TIME: 1.5,
  HEARTS_START: 3, HEARTS_MAX: 10, BONUS_HEART_STACK: 4,
  COMBO: { gems: 8, ammo: 15, heart: 25 },
  WATER: { base: 17, perM: 0.2, maxBonus: 50, rubberGap: 1.4, rubberK: 0.18 },
  ZONE_M: 120,
  GEN: { rowsPerLayer: 4, bigClusterEvery: [6, 10], veinLen: [2, 5], qEvery: 2, hiddenEvery: 6, tntEvery: 3 },
  JUICE: { hitStopMs: { soft: 0, hard: 40, crystal: 60, boss: 120 }, shake: [0, 0.15, 0.35], slowMoS: 0.25, debrisMin: 6, debrisLife: 0.6 },
  BUDGET: { drawCalls: 60, tris: 50000, debris: 500, particles: 800 },
};
```
ปืน: ค่าตั้งต้นจาก `GUNS` ใน prototype v3 (pistol/shotgun/smg/laser) ย้ายไป `guns.ts` แล้วเพิ่มตาม GDD §6

## 6. Milestones (gated — จบ M แล้ว commit + tag + อัปเดต STATUS.md + รอเจ้าของอนุมัติ)

| M | ชื่อ | Deliverable | Gate |
|---|---|---|---|
| M0 | Scaffold | Vite+TS+three+vitest+Capacitor init, i18n th/en, `tuning.ts`, `?debug=1` overlay, CI lint/test | `npm run dev` ขึ้น Title 2 ภาษาสลับได้, `npm test` ผ่าน |
| M1 | Core port | `src/core/` ครบตาม prototype v3 (grid, gen, physics, player, enemy 3 ตัว, bullet, water, combo) + render 3D แบบกล่องสี InstancedMesh | เล่นบนมือถือจริง **ฟีลเหมือน v3**, bot-play 1,000 รอบไม่มีชั้นที่ลงไม่ได้, 60fps, draw calls ≤ 60 |
| M2 | Juice & materials | materials.ts ครบ biome 1–3, DebrisRenderer, Juice.ts (hit-stop/shake/flash/slow-mo), เสียง 2 ชั้น, บล็อก ?/ซ่อน/ร้าว/หินโต/TNT/vein, ดรอปเด้งออกจากบล็อก | ยิงดิน/หิน/คริสตัล/TNT แล้ว "สะใจ" ตามเช็กลิสต์ GDD §3.2 ทุกข้อ, debris pool ไม่เกิน 500, fps ไม่ตก |
| M3 | Biomes & enemies | biome 1–6 พร้อมกติกาพิเศษ, ศัตรู 30 ตัว (5 role × 6), บอส 3 (ตอนนี้ 7), ห้องพัก + ร้าน + เลือกอัปเกรด 16 (ตอนนี้ 20) | ผู้เล่นทั่วไปถึง 120 m ใน 10 รอบ, ทุก role มี test, บอสทุกตัวตายได้ด้วยปืนพก |
| M4 | Items & crystals | power-up 10, ปืน 12, คริสตัล 24+6, codex, ตารางดรอปตาม GDD §4.4, ชิ้นส่วนชุด | ดรอป rate จาก bot-play ตรง GDD ±10%, ทุกปืนมีเอฟเฟกต์เศษ/เสียงเฉพาะ |
| M5 | Art & audio | แทน primitive ด้วย glTF low-poly ทีละตัว, ชุด 8, BGM 6 biome, อนิเมชัน squash/stretch | ไม่มี placeholder, triangles ≤ 50k, แอป ≤ 40 MB |
| M6 | Meta & online | Save, สไตล์ 5, ภารกิจรายวัน, Daily Dive (seed), Leaderboard Supabase 3 บอร์ด, Settings (เสียง/สั่น/ภาษา/ลบข้อมูล), Tutorial 20 วิ | ปิดแอปเปิดใหม่ข้อมูลครบ, leaderboard ≤ 2 วิ, seed เดียวกัน = ด่านเดียวกันทุกเครื่อง |
| M7 | Monetize & polish | AdMob (rewarded continue/×2/ทดลอง, interstitial ทุก 3 รอบ ข้าม 3 รอบแรก), IAP ปืน/ชุด/ตัดโฆษณา/คริสตัล, safe area, haptics, memory soak | เล่น 30 นาที memory ไม่โต, โฆษณาโชว์ถูกจังหวะบนเครื่องจริง, IAP sandbox ผ่าน |
| M8 | Store | AAB signed + iOS archive, ไอคอน/สกรีนช็อต/feature graphic 2 ภาษา, privacy policy URL, `docs/STORE.md`, internal test | อัปโหลด internal track ทั้งสองสโตร์สำเร็จ |

ถ้า M ไหนใหญ่เกิน 1 session แตกเป็น M2a/M2b ใน STATUS.md แต่ gate เดิมคงไว้

## 7. กฎการทำงาน

- อ่าน `STATUS.md` ก่อน อัปเดตก่อนจบทุก session (format §8)
- ทำทีละ milestone ห้ามข้าม ห้ามทำของ M ถัดไป "นิดเดียว"
- แก้ค่าใน `tuning.ts` ต้องจดเหตุผลใน STATUS.md — ฟีลคือสินค้า
- ก่อนแตะ `core/Physics.ts` หรือ `Input.ts` ให้เปิด prototype v3 เทียบเสมอ
- ทุกไฟล์ใน `src/core/` ต้องมี test · ทุก key ใน th.json ต้องมีใน en.json (test บังคับ)
- ทุกวัตถุใหม่ที่ยิงได้ต้องผ่านเช็กลิสต์ juice ก่อน merge: เศษ ≥6 / hit-stop / shake / flash / เสียง 2 ชั้น / ดรอปเด้ง
- วัด `?debug=1` ทุกครั้งที่เพิ่มของบนจอ — เกินงบ §3 = ต้องแก้ก่อน ไม่ใช่ "ค่อยว่ากัน"
- Commit เล็ก ข้อความ `M2: <สิ่งที่ทำ>` · จบ milestone แท็ก `m2-done`
- เจอทางเลือก design ที่ GDD/CLAUDE.md ไม่ครอบคลุม → เลือกทางที่ **ระบบน้อยกว่า** แล้วจดถามใน STATUS.md
- ตอบ/เขียนเอกสารภาษาไทย · โค้ด/comment/commit ภาษาอังกฤษ · ข้อความในเกมผ่าน i18n เท่านั้น

## 8. STATUS.md format

```md
# STATUS
Milestone ปัจจุบัน: M1
สถานะ: กำลังทำ / รออนุมัติ / ติดปัญหา

## ทำเสร็จ session ล่าสุด
- ...

## ค้างอยู่ / ขั้นต่อไป
- ...

## ตัวเลข perf ล่าสุด (เครื่องทดสอบ · fps · draw calls · tris · debris)
- ...

## เปลี่ยน tuning (วันที่ · ค่า · เหตุผล)
- ...

## คำถามถึงเจ้าของโปรเจกต์
- ...
```

## 9. คำสั่ง

```
npm run dev            # เว็บ dev server (เปิดบนมือถือผ่าน LAN ได้)
npm test               # vitest (core + i18n keys)
npm run bot            # scripts/bot-play.ts — N รอบ: reachability, ความลึกเฉลี่ย, ดรอป rate
npm run bosses         # บอสทุกตัว 200 seed ปืนพกล้วน — ต้องผ่าน 70% ทุกตัว (M3 gate · ขยายจาก 60 ตามเจ้าของ 2026-09-01)
npm run pay            # โลกจ่ายคริสตัลเท่าไหร่ แยกตามช่วงความลึก
npm run build          # Vite → dist/
npx cap sync           # dist → android/ios
npx cap run android    # รันเครื่องจริง
npm run perf           # Playwright เปิด ?debug=1 เล่น 60 วิ รายงานงบ §3
```

## 10. เริ่มต้น session แรก

1. อ่านไฟล์นี้ + `docs/GDD.md` + `docs/prototype/dig-down-v3.html` ทั้งไฟล์
2. สร้าง `STATUS.md` ตาม §8 ตั้ง Milestone = M0
3. สร้าง `docs/ARCH.md` สั้นๆ อธิบายการแยก `core/` (2D logic) กับ `render/` (three) และ flow ของ 1 เฟรม
4. หยุดรอเจ้าของอ่าน ARCH.md ก่อนเริ่ม M0
