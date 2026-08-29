# ARCH — โครงสร้าง Phi Punch

> CLAUDE.md §10 ข้อ 3 สั่งให้เขียนไฟล์นี้: การแยก `core/` กับ `render/`, flow 1 เฟรม,
> และวิธีวัด input latency

---

## 1. กฎข้อเดียวที่ทุกอย่างตั้งอยู่บนมัน

```
src/core/     ←  เกม        ไม่ import three ไม่แตะ DOM
src/render/   ←  ภาพ        อ่าน core · core ไม่เคยรู้ว่ามี renderer อยู่
```

**`core/` คือเกม 1 มิติ** — ผู้เล่นอยู่กลาง ทุกอย่างอยู่บนเลนซ้าย/ขวาที่ระยะ `x`
(บวกเสมอ ลดลงเสมอ) ไม่มีที่ไหนใน `core/` รู้ว่าของถูกวาดตรงไหนบนจอ

**ทำไมต้องเข้มขนาดนี้** — ไม่ใช่ความสวยงามทางสถาปัตยกรรม แต่เพราะ:

1. **`npm run bot` เล่นได้ 30 ด่าน × 6 ตัวละคร × 16 รอบ ในไม่กี่นาที** โดยไม่ต้องเปิดเบราว์เซอร์
   บั๊กความยุติธรรม 6 ตัวใน `docs/RESEARCH.md` §5.5 เจอด้วยวิธีนี้ทั้งหมด
   ถ้า core ผูกกับ three จะวัดไม่ได้เลย
2. **`npm test` รันบน node เปล่าๆ** — 90 tests ใน ~1.5 วินาที
3. **เปลี่ยนวิธีวาดได้โดยไม่แตะกฎเกม** — ถ้าวันหลังอยากเปลี่ยนจาก primitive เป็น glTF (M5)
   `core/` ไม่ขยับแม้แต่บรรทัดเดียว

## 2. 1 เฟรมเกิดอะไรบ้าง

```
requestAnimationFrame(frame)
│
├─ 1. juice.simScale(dtReal)      → เวลาสำหรับ simulation เฟรมนี้
│                                    hit-stop คืน 0 = โลกหยุด แต่จอยังวาด 60fps
│                                    slow-mo คืน 0.35
│
├─ 2. run.advance(dtReal × scale) → เดินด้วย fixed step 1/120 วิ
│     └─ ต่อ 1 step:  spawner หรือ boss → arena.update()
│                     arena: timer → obstacle → enemy → projectile → duel → governor
│
├─ 3. drainAndReact()             → events → juice / fx / hud / sfx
│
├─ 4. band.update()               → จองบีตล่วงหน้า 0.25 วิ (ไม่ผูกกับ rAF)
│     scene.setZones()            → กรอบระยะบนพื้นตามระยะจริงของเฟรมนี้
│     actors.sync() / syncBoss()
│
├─ 5. fx.update() · juice.update() → กล้อง punch-in + สั่น
└─ 6. scene.render()
```

**ทำไม fixed step** — ถ้าเดินตามเวลาจริง seed เดียวกันจะได้คลื่นผีไม่เหมือนกันบนเครื่องคนละรุ่น
Daily Duel (GDD §6.4) และตัวเลข bot ทุกตัวใน STATUS.md จะไร้ความหมายทันที
เศษเวลาที่เหลือส่งให้ renderer ไป interpolate (`run.alpha`)

**ทำไม `advance` cap ที่ 0.25 วิ** — แท็บที่ถูกสลับไปพื้นหลังจะคืน delta เป็นวินาที
ถ้าไม่ cap จะพยายามไล่เก็บเป็นร้อย step แล้วค้าง — ทิ้งเวลานั้นไปถูกแล้ว ผู้เล่นไม่ได้ดูอยู่

**ทำไม hit-stop อยู่ก่อนทุกอย่าง** — hit-stop คือ "หยุด simulation แต่ไม่หยุดวาด"
ถ้าไปวางไว้ท้าย loop มันจะกลายเป็น "หยุดวาด" ซึ่งคือเฟรมตก ไม่ใช่ juice

## 3. Input latency ≤ 1 เฟรม — วัดยังไง

CLAUDE.md §3 กำหนดไว้ และวิธีที่มันจะหายไปไม่ใช่ฮาร์ดแวร์ แต่คือ state machine
ที่บันทึกการแตะไว้แล้วค่อยไปทำตอนต้น loop รอบหน้า

**เราจึงไม่ queue อะไรเลย:**

```ts
// systems/Input.ts
private down = (e: PointerEvent): void => {
  const t0 = e.timeStamp || performance.now();
  this.onStrike(side);                    // → run.strike() → arena.strike() ทันที
  const dt = performance.now() - t0;      // ← เวลาจริงจาก event ถึงหมัดออก
  this.samples.push(dt);
};
```

- `e.timeStamp` อยู่บนนาฬิกาเดียวกับ `performance.now()` → ตัวเลขนี้คือ end-to-end จริง
- เก็บ 30 ตัวอย่างล่าสุด แล้วรายงาน **median** ที่ `?debug=1` บรรทัด `latency`
- `scripts/smoke.mjs` fail build ถ้า latency เกิน **1 เฟรมของเครื่องที่รันจริง**
  (ไม่ได้ hardcode 16.7 ms — สัญญาคือ "หนึ่งเฟรม" ซึ่งเท่ากับ 16.7 ms เฉพาะตอน 60Hz
  เครื่อง CI ที่เรนเดอร์ด้วยซอฟต์แวร์ได้ 26 fps การ hardcode จะ fail เพราะเครื่องช้า ไม่ใช่เพราะโค้ดช้า)

## 4. ระนาบเล่นโปรเจกต์ 1:1

กล้องมองตรง ไม่เอียง อยู่ห่าง `(H/2) / tan(fov/2)` → **1 หน่วยที่ z=0 = 1 CSS pixel**

นี่คือสิ่งที่ทำให้ตัวเลขจาก prototype มีความหมาย: กรอบตี 72px คือ 72px จริงๆ

- ความลึกได้จาก **geometry** (พื้นทอดยาว ตัวละครเป็นกล่องมีความหนา ฉากอยู่หลายระยะ)
  ไม่ใช่จากการเอียงกล้อง — เอียงแล้วกรอบตีบนจอจะไม่เท่ากรอบตีใน simulation
  ซึ่งเป็นบั๊กที่คนจะโทษว่า "ฟีลไม่ดี" แทนที่จะรู้ว่าเป็นบั๊ก
- `npm run check:3d` ยิงคำถามนี้กับกล้องจริงในเบราว์เซอร์: project จุดที่รู้ค่า
  แล้วเทียบกับที่คณิตศาสตร์บอก + ตรวจว่าไม่มี instance ของ gameplay หลุดออกจากระนาบ
- **ข้อยกเว้นเดียว**: บอสยืนถอยหลังไป 240 หน่วย แล้วขยายชดเชย
  (กล้องระดับสายตา → ของที่ไกลกว่าจะมี*เท้า*สูงกว่าบนจอ = องค์ประกอบแบบ Punch-Out)
  บอสไม่ใช่เป้าที่ตัดสินด้วยกรอบระยะ จึงไม่กระทบกฎ

## 5. แผนที่ไฟล์

| ไฟล์ | หน้าที่ | หมายเหตุ |
|---|---|---|
| `core/Arena.ts` | การต่อสู้ทั้งหมด — ตี/โดน/ผี/สิ่งกีดขวาง/ปาของ/ดวล/สัตว์ขี่/ไม้ตาย | ไฟล์ใหญ่สุด แต่แยกแล้วจะต้องส่ง state ไปมา |
| `core/Spawner.ts` | ใครมา ข้างไหน เมื่อไหร่ + จังหวะด่านแบบเฟส | |
| `core/Boss.ts` | state machine `idle→tell→window→recover` | ไม่มีอะไรทำร้ายใครได้นอก `window` |
| `core/Run.ts` | ด่าน + fixed timestep + ดาว | |
| `config/*.ts` | ข้อมูลล้วน — ผี 24 · ตัวละคร 6 · สัตว์ขี่ 8 · สิ่งกีดขวาง 12 · บอส 5 · ฉาก 6 | render อ่านตารางเดียวกับ core สีกับรูปร่างจึงไม่มีทางหลุดจากกัน |
| `render/Scene.ts` | กล้อง แสง พื้น ท้องฟ้าไล่สี ฉากหลัง กรอบระยะบนพื้น | |
| `render/shapes.ts` | รูปทรง low-poly 9 แบบ + สัตว์ 8 ตัว merge เป็น geometry เดียวต่อแบบ | ทำให้ผีทั้งจอ = 9 draw call |
| `render/ActorRenderer.ts` | ผี/สิ่งกีดขวาง/ของที่ปามา/นักมวย/สัตว์/บอส | |
| `render/Juice.ts` | hit-stop · shake · punch-in · slow-mo | |
| `render/Fx.ts` | เศษ (lit) + ประกาย (additive) 2 pool | |
| `audio/MuayBand.ts` | วงมวย 4 ชั้น จองบีตล่วงหน้า | |
| `ui/*.ts` | HUD/panel เป็น HTML ทับ canvas | ตัวหนังสือใน WebGL = font atlas + draw call ต่อ label |

## 6. งบที่ต้องไม่เกิน (CLAUDE.md §3) และวิธีบังคับ

| งบ | บังคับที่ไหน |
|---|---|
| draw calls ≤ 50 | `smoke.mjs` อ่านจาก `?debug=1` แล้ว fail |
| triangles ≤ 40k | เหมือนกัน |
| latency ≤ 1 เฟรม | เหมือนกัน (เทียบกับ fps ที่วัดได้จริง) |
| ผีบนจอ ≤ 24 | `MAX_PER_SHAPE` ต่อ InstancedMesh |
| เศษ ≤ 400 · particle ≤ 600 | `Fx` จอง pool ตาม `T.BUDGET` ตอนสร้าง ไม่โตอีกเลย |
| เงาปิดเองเมื่อ fps 3 วิแรก < 50 | `main.ts` `updateDebug()` |
| ผีทุกตัวอ่านออกใน 0.5 วิ | `scripts/roster-sheet.mjs` ทำ contact sheet ให้ดูด้วยตา |
| ตัวละครห่างกันไม่เกิน ±15% | `npm run bot` |
| ทุกด่านผ่านได้ | `SWEEP=1 npm run bot` |
| tell ≥ 0.4 · window ≥ 0.25 | `tests/boss.test.ts` |
| `T` ตรงกับ CLAUDE.md §5 | `tests/tuning.test.ts` อ่าน §5 กลับมาเทียบทั้งก้อน |
