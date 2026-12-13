-- Tuning values shared by server and client.
local Config = {}

Config.TOTAL_DAYS = 30
Config.DAY_LENGTH = 150 -- seconds
Config.NIGHT_LENGTH = 90

-- Survival (per second)
Config.OXYGEN_DRAIN = 0.6 -- outside the base
Config.OXYGEN_REFILL_DAY = 5 -- inside the base
Config.OXYGEN_REFILL_NIGHT = 2
Config.OXYGEN_DAMAGE = 5 -- health lost per second at 0 oxygen
Config.HUNGER_DRAIN = 0.25
Config.HUNGER_DAMAGE = 2
Config.FOOD_RESTORE = 40
Config.CANISTER_RESTORE = 50

-- Ship
Config.REPAIR_COST = 10 -- scrap per repair step
Config.REPAIR_STEP = 1 -- percent per step

-- Combat
Config.ATTACK_RANGE = 11
Config.ATTACK_DAMAGE = 20
Config.ATTACK_COOLDOWN = 0.45
Config.CREATURE_HEALTH = 40
Config.CREATURE_DAMAGE = 10
Config.CREATURE_HIT_RANGE = 5
Config.CREATURE_SCRAP = 2

-- Creature kinds: multipliers on the base numbers above. `from` = first day it appears.
Config.CREATURE_KINDS = {
	crawler = { scale = 1, health = 1, speed = 1, damage = 1, scrap = 1, from = 1 },
	runner = { scale = 0.6, health = 0.5, speed = 1.55, damage = 0.6, scrap = 1, from = 1 },
	brute = { scale = 1.4, health = 3, speed = 0.62, damage = 2, scrap = 3, from = 3 },
	-- never rolled: one arrives on every BOSS_EVERY-th night
	boss = { scale = 1.8, reach = 1.5, health = 12, speed = 0.8, damage = 1.8, scrap = 15, from = 999 },
}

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
Config.BOSS_EVERY = 5 -- nights

-- Daily events (rolled each morning from day 2): chances, the rest is a quiet day.
Config.EVENT_SUPPLY = 0.3 -- supply drop in the base
Config.EVENT_LEAK = 0.25 -- oxygen leak in the base until someone seals it
Config.EVENT_EGGS = 0.2 -- four eggs instead of two
Config.SUPPLY_SCRAP = 25
Config.DUPLICATE_SCRAP = 20 -- team scrap when a hatched pet is one everybody already owns

-- Map geometry (studs). Doors all sit on the Z = 0 line.
Config.BASE = { cx = -20, cz = 0, sx = 110, sz = 96 } -- east wall stays at X = 35
Config.WAREHOUSE = { cx = 125, cz = 0, sx = 100, sz = 80 }
Config.DOOR_PLANES = { 35, 75 } -- X of the walls that have a door
Config.DOOR_WIDTH = 12

-- Shown in the corner of the HUD, so a stale server is easy to spot. Bump on every upload.
Config.BUILD = 29

return Config
