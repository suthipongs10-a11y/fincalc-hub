# Supabase — อันดับออนไลน์ (Phase 4)

โค้ดฝั่งเกมพร้อมแล้ว (`src/systems/leaderboardSupabase.ts`)
เหลือแค่สร้างโปรเจกต์ Supabase แล้วใส่ค่า 2 ตัว — **ไม่ต้องแก้โค้ดเลย**

## 1. ตั้งค่า

สร้างไฟล์ `sky-climber/.env.local` (อยู่ใน `.gitignore` แล้ว ห้าม commit):

```
VITE_SUPABASE_URL=https://xxxxxxxxxxxx.supabase.co
VITE_SUPABASE_ANON_KEY=eyJhbGciOi...
```

ถ้าไม่มี 2 ค่านี้ เกมจะใช้อันดับในเครื่องต่อไปเหมือนเดิม ไม่พัง

## 2. ตาราง + policy (รันใน SQL Editor ของ Supabase)

```sql
create table if not exists public.scores (
  player_id  text        not null,
  name       text        not null default '',
  country    text        not null default '',
  skin       text        not null default 'puy',
  metres     integer     not null check (metres >= 0 and metres <= 100000),
  day        text        not null,              -- YYYYMMDD เวลาไทย
  week       text        not null,              -- วันจันทร์ของสัปดาห์นั้น
  updated_at timestamptz not null default now(),
  primary key (player_id, day)
);

-- ดัชนีตามรูปแบบ query ที่เกมยิงจริง
create index if not exists scores_all_time on public.scores (metres desc);
create index if not exists scores_daily    on public.scores (day, metres desc);
create index if not exists scores_weekly   on public.scores (week, metres desc);
create index if not exists scores_country  on public.scores (country, metres desc);

alter table public.scores enable row level security;

-- ใครก็อ่านได้ (กระดานอันดับเป็นสาธารณะ)
create policy scores_read on public.scores
  for select using (true);

-- ใครก็ส่งคะแนนได้ แต่เขียนทับได้เฉพาะแถวของ player_id + day เดิม
-- และคะแนนใหม่ต้องดีกว่าเดิมเท่านั้น
create policy scores_insert on public.scores
  for insert with check (char_length(player_id) between 8 and 64);

create policy scores_update on public.scores
  for update using (true) with check (metres > (select s.metres from public.scores s
    where s.player_id = scores.player_id and s.day = scores.day));
```

## 3. ข้อจำกัดที่ต้องรู้ (สำคัญ)

**ตอนนี้ยังไม่มี auth** — เกมส่ง `player_id` ที่สร้างในเครื่อง ใครก็ปลอมคะแนนได้ด้วย
การยิง REST ตรงๆ ยอมรับได้ตอนเริ่มต้นเพราะยังไม่มีอะไรให้เสีย แต่**ก่อนโปรโมตจริง**
ต้องทำอย่างใดอย่างหนึ่ง:

1. **Supabase anonymous auth** — ผูก `player_id` กับ `auth.uid()` แล้วเปลี่ยน policy เป็น
   `using (auth.uid()::text = player_id)` (ต้องเพิ่ม dependency → ต้องขออนุมัติตาม §2)
2. **ตรวจ replay ฝั่งเซิร์ฟเวอร์** — sim ของเราเป็น deterministic อยู่แล้ว
   ส่ง `seed + input log` ไปให้ Edge Function เล่นซ้ำแล้วเทียบความสูง
   วิธีนี้กันโกงได้จริงและเป็นแผน Phase 5 (ทางเดียวกับที่ทำ ghost race)

**เพดานคะแนน 100000** ใน `check` เป็นกันเหนียวขั้นต่ำ ไม่ใช่การกันโกงจริง

## 4. พฤติกรรมเมื่อเน็ตหลุด

- ส่งคะแนนเป็น fire-and-forget + **คิวถาวรในเครื่อง** (สูงสุด 25 แถวล่าสุด)
  คะแนนที่ได้ตอนออฟไลน์จะถูกส่งอัตโนมัติตอนเปิดเกมครั้งถัดไป
- อ่านอันดับไม่สำเร็จ = คืนลิสต์ว่าง จอไม่ค้าง ไม่ crash
- ทั้งสองเส้นทางมี test คุมใน `tests/leaderboard.test.ts`

## 5. เกณฑ์ผ่าน Phase 4

- ปิดแอปเปิดใหม่ข้อมูลอยู่ครบ
- อันดับขึ้นภายใน 2 วินาที
- เปิดโหมดเครื่องบินแล้วเล่นจบรอบ → ไม่ค้าง และคะแนนขึ้นเมื่อกลับมาออนไลน์
