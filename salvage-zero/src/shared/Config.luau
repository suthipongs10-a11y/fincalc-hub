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

-- Map geometry (studs). Doors all sit on the Z = 0 line.
Config.BASE = { cx = 0, cz = 0, sx = 70, sz = 70 }
Config.WAREHOUSE = { cx = 125, cz = 0, sx = 100, sz = 80 }
Config.DOOR_PLANES = { 35, 75 } -- X of the walls that have a door
Config.DOOR_WIDTH = 12

-- Shown in the corner of the HUD, so a stale server is easy to spot. Bump on every upload.
Config.BUILD = 14

return Config
