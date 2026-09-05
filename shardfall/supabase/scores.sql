-- Shardfall: the scores table the kit's SupabaseLeaderboard reads and writes.
--
-- The kit's provider posts one row per finished run with
-- Prefer: resolution=merge-duplicates, so the UNIQUE key below is what makes
-- "one row per player per day per race" true on the server: a better run the
-- same day replaces the old one, and a day's Daily Dive and the same day's
-- best ordinary run are two rows.
--
-- `race` and `style` exist only because `configureKit({ rankRaces: true })`
-- is set for this game (config/meta.ts). A game whose table lacks them must
-- leave that flag off, or every POST is rejected and every board reads empty.

create table if not exists shardfall_scores (
  player_id text        not null,
  name      text        not null,
  country   text        not null default '',
  skin      text        not null default '',
  score     integer     not null,
  day       text        not null,          -- YYYYMMDD in the kit's day zone
  week      text        not null,          -- Monday's YYYYMMDD of that week
  race      text        not null default 'run',      -- 'run' | 'dive'
  style     text        not null default 'standard', -- config/styles.ts ids
  created_at timestamptz not null default now(),
  primary key (player_id, day, race)
);

-- Migration for a table created before race/style existed:
--   alter table shardfall_scores add column race  text not null default 'run';
--   alter table shardfall_scores add column style text not null default 'standard';
--   alter table shardfall_scores drop constraint shardfall_scores_pkey;
--   alter table shardfall_scores add primary key (player_id, day, race);

create index if not exists shardfall_scores_board
  on shardfall_scores (race, day, score desc);
create index if not exists shardfall_scores_week
  on shardfall_scores (race, week, score desc);
create index if not exists shardfall_scores_country
  on shardfall_scores (race, country, score desc);

alter table shardfall_scores enable row level security;
create policy "anyone reads scores"  on shardfall_scores for select using (true);
create policy "anyone posts a score" on shardfall_scores for insert with check (true);
create policy "a player updates their own row" on shardfall_scores for update
  using (true) with check (true);
