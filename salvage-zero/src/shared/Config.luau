-- Tuning values shared by server and client.
local Config = {}

-- One run: 10 days, about 25 minutes.
Config.TOTAL_DAYS = 10
Config.DAY_LENGTH = 90 -- seconds (build 34 test: 75 s left a phone player no time for the event)
Config.NIGHT_LENGTH = 60

-- Survival (per second)
Config.OXYGEN_DRAIN = 1.1 -- outside the base: a 60 s Cargo Bay trip leaves about 35
Config.OXYGEN_REFILL_DAY = 8 -- inside the base
Config.OXYGEN_REFILL_NIGHT = 3
Config.OXYGEN_DAMAGE = 5 -- health lost per second at 0 oxygen
Config.HUNGER_DRAIN = 0.45
Config.HUNGER_DAMAGE = 3
Config.FOOD_RESTORE = 40
Config.CANISTER_RESTORE = 50
Config.START_FOOD = 2
Config.START_CANISTERS = 1

-- Health: no free regeneration. Slow healing in the base by day, part heal at dawn.
Config.REGEN_IN_BASE_DAY = 1 -- health per second
Config.DAWN_HEAL = 0.3 -- fraction of max health healed at dawn

-- Death: the team drops part of its scrap and the player waits longer to respawn.
Config.DEATH_SCRAP_FRACTION = 0.25
Config.RESPAWN_TIME = 8 -- alone: seconds before coming back at the base
-- Knocked out: a teammate can revive you where you fell (free). Coming back at the
-- base instead costs one of the team's shared lives and the scrap above. With no
-- lives left you wait for a teammate or for dawn; if nobody is standing, the run is lost.
Config.START_LIVES = 3
Config.BOSS_LIFE = 1 -- lives gained for killing a boss
Config.REVIVE_WINDOW = 20 -- with teammates: seconds they have to revive you
Config.REVIVE_HEALTH = 0.5 -- fraction of max health after a revive

-- Supply crates in the Cargo Bay (12, refilled every morning).
Config.CRATE_SCRAP_MIN = 4
Config.CRATE_SCRAP_MAX = 9
Config.CRATE_FOOD_CHANCE = 0.1
Config.CRATE_O2_CHANCE = 0.05 -- at 0.1 the bot ended a run with 19 unused canisters

-- Ship
Config.REPAIR_COST = 10 -- scrap per repair step (at 12 the bot reached only 9% a day)
Config.REPAIR_STEP = 1 -- percent per step
Config.LAUNCH_TIME = 40 -- seconds the team must defend the ship after pressing LAUNCH

-- Combat
Config.ATTACK_RANGE = 11
Config.ATTACK_DAMAGE = 20
Config.ATTACK_COOLDOWN = 0.45
Config.CREATURE_HEALTH = 40
Config.CREATURE_HEALTH_PER_DAY = 6
Config.CREATURE_DAMAGE = 4 -- build 33: three crawlers killed a full-health player in about 6 s on night 1
Config.CREATURE_DAMAGE_PER_DAY = 0.6
Config.CREATURE_HIT_RANGE = 5
Config.CREATURE_HIT_COOLDOWN = 1.2 -- each creature hits at most this often
Config.CREATURE_SPEED = 11
Config.CREATURE_SPEED_PER_DAY = 0.3
Config.CREATURE_SCRAP = 2

-- Night waves: aliens crawl out of the vents near the players.
Config.WAVE_EVERY = 12 -- seconds between waves
Config.WAVE_SIZE = 1.5 -- plus WAVE_SIZE_PER_DAY x day: 2 on night 1, 5 on night 5, 8 on night 10
Config.WAVE_SIZE_PER_DAY = 0.6
Config.WAVE_PER_EXTRA_PLAYER = 0.5 -- wave size multiplier added per extra player
Config.MAX_ALIVE = 5 -- plus one per day; grows with extra players like the wave size
Config.SPAWN_DISTANCE = { 22, 32 } -- studs from the player

-- Creature kinds: multipliers on the base numbers above. `from` = first day it appears.
Config.CREATURE_KINDS = {
	crawler = { scale = 1, health = 1, speed = 1, damage = 1, scrap = 1, from = 1 },
	runner = { scale = 0.6, health = 0.5, speed = 1.55, damage = 0.6, scrap = 1, from = 1 },
	brute = { scale = 1.4, health = 3, speed = 0.62, damage = 2, scrap = 3, from = 3 },
	-- never rolled: one arrives on every BOSS_EVERY-th night
	boss = { scale = 1.8, reach = 1.5, health = 12, speed = 0.8, damage = 2.2, scrap = 15, from = 999 },
	-- daytime event: a rogue security robot in the Cargo Bay
	robot = { scale = 1, reach = 1.3, health = 6, speed = 0.55, damage = 2, scrap = 20, from = 999 },
}

-- Pets fight: the equipped pet zaps the nearest alien near its owner.
Config.PET_RANGE = 18
Config.PET_ATTACK_EVERY = 1.5
Config.PET_DAMAGE = { Common = 10, Rare = 16, Epic = 24, Legendary = 34 }
-- Collection bonuses (kept on the account, like the pets). Pet levels are in Pets.luau.
Config.COLLECTION_HEALTH_KINDS = 3 -- this many kinds owned:
Config.COLLECTION_HEALTH = 10 -- + max health
Config.COLLECTION_FULL_ZAP = 0.5 -- all kinds owned: time between zaps is multiplied by this

-- Trader stall in the base: prices in scrap.
Config.SHOP = {
	{ id = "food", name = "Food Ration", cost = 6 },
	{ id = "o2", name = "O2 Canister", cost = 8 },
	{ id = "medkit", name = "Medkit (full heal)", cost = 12 },
	-- team upgrades for this run: each level costs `cost` x (level + 1)
	{ id = "weapon", name = "Sharper Blade (+8 damage)", cost = 15, level = "WeaponLevel", max = 5 },
	{ id = "armor", name = "Armor Plating (+20 health)", cost = 15, level = "ArmorLevel", max = 5 },
}
Config.WEAPON_BONUS = 8 -- damage per WeaponLevel
Config.ARMOR_BONUS = 20 -- max health per ArmorLevel
Config.BOSS_EVERY = 5 -- nights (5 and 10)

-- Daily events: one every day from day 1, two a day from EVENT_DOUBLE_FROM.
-- Picked from a shuffled list so the same event does not repeat day after day.
Config.EVENTS = { "meteors", "robot", "survivor", "supply", "leak", "eggs", "trader", "secret" }
Config.EVENT_DOUBLE_FROM = 4
Config.SUPPLY_SCRAP = 25
Config.METEOR_COUNT = 14 -- meteors in one shower
Config.METEOR_DAMAGE = 30
Config.METEOR_RADIUS = 7
Config.METEOR_WARNING = 2 -- seconds the red circle shows before impact
Config.METEOR_CHUNK_SCRAP = 5 -- each crater leaves a chunk to collect (at 6 a shower paid 84, twice any other event)
Config.SURVIVOR_REWARD = 35 -- scrap when the survivor reaches the base
-- Crew rank: permanent, kept on the account. XP comes at the end of every run.
Config.XP_PER_DAY = 1 -- per day reached (1-10)
Config.XP_WIN = 10 -- extra for escaping
Config.RANK_XP = { 0, 10, 25, 45, 70, 100, 140, 190, 250, 320 } -- total XP for rank 1, 2, ...
Config.RANK_START_SCRAP = 4 -- scrap a run starts with, per rank above 1, per player

-- Returns the rank for an XP total, the XP into that rank and the XP the next rank
-- needs from there (nil at the top rank).
function Config.rank(xp: number): (number, number, number?)
	local rank = 1
	for n, need in Config.RANK_XP do
		if xp >= need then
			rank = n
		end
	end
	local nextAt = Config.RANK_XP[rank + 1]
	return rank, xp - Config.RANK_XP[rank], if nextAt then nextAt - Config.RANK_XP[rank] else nil
end

Config.DUPLICATE_SCRAP = 20 -- team scrap when a hatched pet is at its top level for everybody
Config.EGG_SALVAGE_SCRAP = 8 -- team scrap for an egg taken while the incubator is full

-- Trader ship: hovers in the hangar for one day (not before TRADER_FROM_DAY) with three
-- of these offers, each sold once. Prices in scrap.
Config.TRADER_FROM_DAY = 3
Config.TRADER_HULL = 5 -- percent of ship the hull plates repair
Config.TRADER_OFFERS = {
	{ id = "hull", name = "Hull Plates (+5% ship)", cost = 30 },
	{ id = "egg", name = "Rare Egg", cost = 25 },
	{ id = "kit", name = "Field Kit (heal, +2 food, +2 O2)", cost = 14 },
	{ id = "blade", name = "Blade Upgrade (+1 level)", cost = 20 },
}
-- Secret room behind the Cargo Bay's south wall: the cache holds this much scrap and a rare egg.
Config.SECRET_SCRAP = 40

-- Map geometry (studs). Doors all sit on the Z = 0 line.
Config.BASE = { cx = -20, cz = 0, sx = 110, sz = 96 } -- east wall stays at X = 35
Config.WAREHOUSE = { cx = 125, cz = 0, sx = 100, sz = 80 }
Config.DOOR_PLANES = { 35, 75, 175 } -- X of the walls that have a door
-- Zone 3, behind a locked door in the Cargo Bay's east wall (shares that wall).
Config.MEDBAY = { cx = 210, cz = 0, sx = 70, sz = 60 }
Config.MEDBAY_COST = 40 -- scrap to unlock the door, once per run
Config.CLONE_COST = 50 -- scrap for +1 team life at the clone vat, once a day
Config.DOOR_WIDTH = 12

-- Shown in the corner of the HUD, so a stale server is easy to spot. Bump on every upload.
-- More players (each extra one adds this fraction). One player is unchanged.
Config.HEALTH_PER_EXTRA_PLAYER = 0.25 -- creature and boss health
Config.CRATE_PER_EXTRA_PLAYER = 0.5 -- crate scrap and food/O2 chance
Config.RANK_START_SCRAP_MAX = 40 -- most starting scrap the whole team's ranks can add

-- Defenses, bought with scrap, for one run.
Config.TURRET_SOCKETS = { { 16, -14 }, { -10, 26 }, { 106, -13 } } -- X, Z: two in the base, one in the Cargo Bay
Config.TURRET_COST = { 35, 50, 70 } -- build, then upgrade to level 2 and 3
Config.TURRET_DAMAGE = { 10, 16, 24 } -- by level
Config.TURRET_RANGE = 32
Config.TURRET_EVERY = 1 -- seconds between shots
Config.BLASTER_RACK = { 30, 33 } -- X, Z in the base
Config.BLASTER_COST = 60
Config.BLASTER_RANGE = 40
Config.BLASTER_DAMAGE = 14 -- plus half the blade bonus

Config.BUILD = 57

return Config
