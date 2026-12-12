-- SALVAGE ZERO server: day/night cycle, survival, loot, ship repair.
local Lighting = game:GetService("Lighting")
local LogService = game:GetService("LogService")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local TweenService = game:GetService("TweenService")

local Config = require(ReplicatedStorage.Shared.Config)
local World = require(script.Parent.World)
local Creatures = require(script.Parent.Creatures)
local Eggs = require(script.Parent.Eggs)

-- Shared state, replicated to clients through attributes.
local state = Instance.new("Folder")
state.Name = "GameState"
for name, value in
	{
		Day = 1,
		Phase = "Day",
		TimeLeft = Config.DAY_LENGTH,
		Scrap = 0,
		Food = 2,
		Canisters = 1,
		Ship = 0,
		Outcome = "",
		LastError = "",
		WeaponLevel = 0,
		ArmorLevel = 0,
		BossHealth = 0,
		BossMax = 0,
		Leak = false,
	}
do
	state:SetAttribute(name, value)
end
state.Parent = ReplicatedStorage

local remotes = Instance.new("Folder")
remotes.Name = "Remotes"
local actionRemote = Instance.new("RemoteEvent")
actionRemote.Name = "Action"
actionRemote.Parent = remotes
local toastRemote = Instance.new("RemoteEvent")
toastRemote.Name = "Toast"
toastRemote.Parent = remotes
local shopRemote = Instance.new("RemoteEvent")
shopRemote.Name = "Shop"
shopRemote.Parent = remotes
remotes.Parent = ReplicatedStorage

-- Show server errors on the HUD so they can be seen on a phone.
LogService.MessageOut:Connect(function(message, messageType)
	if messageType == Enum.MessageType.MessageError and not string.find(message, "sound", 1, true) then
		state:SetAttribute("LastError", string.sub(message, 1, 300))
	end
end)

local function add(name: string, amount: number)
	state:SetAttribute(name, (state:GetAttribute(name) :: number) + amount)
end

local function toast(player: Player?, text: string)
	if player then
		toastRemote:FireClient(player, text)
	else
		toastRemote:FireAllClients(text)
	end
end

---------------------------------------------------------------- world
Lighting.ClockTime = 0
Lighting.Brightness = 0
Lighting.GlobalShadows = false
Lighting.FogEnd = 100000
Players.RespawnTime = 6

local world = World.build()

local AMBIENT_DAY = Color3.fromRGB(92, 98, 110)
local AMBIENT_NIGHT = Color3.fromRGB(44, 24, 30)

local function setLights(night: boolean)
	local color = if night then AMBIENT_NIGHT else AMBIENT_DAY
	World.setNight(night)
	TweenService:Create(Lighting, TweenInfo.new(3), { Ambient = color, OutdoorAmbient = color }):Play()
end
Lighting.Ambient = AMBIENT_DAY
Lighting.OutdoorAmbient = AMBIENT_DAY

---------------------------------------------------------------- loot crates
local crates: { Part } = {}

local function setCrateOpen(crate: Part, open: boolean)
	crate:SetAttribute("Open", open)
	crate.Transparency = if crate:GetAttribute("Hidden") then 1 elseif open then 0.8 else 0
	crate.CanCollide = crate:GetAttribute("Hidden") == true or not open
	World.setCrateLid(crate, open)
	for _, child in crate:GetChildren() do
		if child:IsA("BasePart") then
			child.Transparency = if open then 0.8 else 0
			child.CanCollide = not open
		end
	end
	local prompt = crate:FindFirstChildOfClass("ProximityPrompt")
	if prompt then
		prompt.Enabled = not open
	end
end

for _, pos in world.cratePositions do
	local crate = World.makeCrate(pos)
	local prompt = Instance.new("ProximityPrompt")
	prompt.ObjectText = "Supply Crate"
	prompt.ActionText = "Open"
	prompt.HoldDuration = 0 -- one tap: holding was easy to miss on a phone
	prompt.MaxActivationDistance = 11
	prompt.RequiresLineOfSight = false
	prompt.Parent = crate
	prompt.Triggered:Connect(function(player)
		if crate:GetAttribute("Open") then
			return
		end
		setCrateOpen(crate, true)
		local scrap = math.random(4, 9)
		if Eggs.perk(player) == "star" then
			scrap = math.floor(scrap * 1.5)
		end
		add("Scrap", scrap)
		local text = "+" .. scrap .. " Scrap"
		if math.random() < 0.35 then
			add("Food", 1)
			text ..= "  +1 Food"
		end
		if math.random() < 0.3 then
			add("Canisters", 1)
			text ..= "  +1 O2"
		end
		toast(player, text)
	end)
	table.insert(crates, crate)
end

task.spawn(World.decorate, crates)

-- An invisible part that only carries a ProximityPrompt.
local function promptSpot(pos: Vector3, objectText: string, actionText: string): ProximityPrompt
	local spot = World.part({
		Name = "PromptSpot",
		Size = Vector3.new(1, 1, 1),
		Position = pos,
		Transparency = 1,
		CanCollide = false,
		CanQuery = false,
	})
	local prompt = Instance.new("ProximityPrompt")
	prompt.ObjectText = objectText
	prompt.ActionText = actionText
	prompt.HoldDuration = 0 -- one tap: holding was easy to miss on a phone
	prompt.MaxActivationDistance = 12
	prompt.RequiresLineOfSight = false
	prompt.Parent = spot
	return prompt
end

-- Free O2 canister on the cargo bay pedestal, once a day.
local pedestalPrompt = promptSpot(World.PEDESTAL + Vector3.new(0, 3, 0), "O2 Canister", "Take")
pedestalPrompt.Triggered:Connect(function(player)
	if not pedestalPrompt.Enabled then
		return
	end
	pedestalPrompt.Enabled = false
	World.setPedestal(false)
	add("Canisters", 1)
	toast(player, "+1 O2 canister")
end)

-- Trader stall in the base.
local TRADER = Vector3.new(26.5, 3, 20)
promptSpot(TRADER, "Trader", "Trade").Triggered:Connect(function(player)
	shopRemote:FireClient(player)
end)

---------------------------------------------------------------- daily events
-- Supply drop: a glowing case near the spawn pad, gone at nightfall.
local supply = World.part({
	Name = "SupplyDrop",
	Size = Vector3.new(5, 4, 5),
	Position = Vector3.new(8, -20, 30),
	Color = Color3.fromRGB(255, 190, 60),
	Material = Enum.Material.Neon,
	CanCollide = false,
})
local supplyPrompt = Instance.new("ProximityPrompt")
supplyPrompt.ObjectText = "Supply Drop"
supplyPrompt.ActionText = "Open"
supplyPrompt.HoldDuration = 0
supplyPrompt.MaxActivationDistance = 12
supplyPrompt.RequiresLineOfSight = false
supplyPrompt.Enabled = false
supplyPrompt.Parent = supply

local function setSupply(shown: boolean)
	supply.Position = Vector3.new(8, if shown then 2 else -20, 30)
	supply.CanCollide = shown
	supplyPrompt.Enabled = shown
end
supplyPrompt.Triggered:Connect(function(player)
	if not supplyPrompt.Enabled then
		return
	end
	setSupply(false)
	add("Scrap", Config.SUPPLY_SCRAP)
	add("Food", 1)
	toast(nil, player.DisplayName .. " opened the supply drop: +" .. Config.SUPPLY_SCRAP .. " Scrap  +1 Food")
end)

-- Oxygen leak: a red vent on the base's south wall; the base stops refilling
-- oxygen (and slowly loses it) until someone seals it.
local leak = World.part({
	Name = "LeakVent",
	Size = Vector3.new(4, 4, 1),
	Position = Vector3.new(-30, -20, Config.BASE.cz + Config.BASE.sz / 2 - 1.6),
	Color = Color3.fromRGB(255, 60, 50),
	Material = Enum.Material.Neon,
	CanCollide = false,
})
local leakPrompt = Instance.new("ProximityPrompt")
leakPrompt.ObjectText = "Oxygen Leak"
leakPrompt.ActionText = "Seal"
leakPrompt.HoldDuration = 0
leakPrompt.MaxActivationDistance = 12
leakPrompt.RequiresLineOfSight = false
leakPrompt.Enabled = false
leakPrompt.Parent = leak

local function setLeak(on: boolean)
	state:SetAttribute("Leak", on)
	leak.Position = Vector3.new(leak.Position.X, if on then 4 else -20, leak.Position.Z)
	leakPrompt.Enabled = on
end
leakPrompt.Triggered:Connect(function(player)
	if state:GetAttribute("Leak") then
		setLeak(false)
		toast(nil, player.DisplayName .. " sealed the oxygen leak")
	end
end)

-- Rolls the day's event. Returns how many eggs to spawn (nil = the usual number).
local function rollEvent(day: number): number?
	setSupply(false)
	setLeak(false)
	if day < 2 then
		return nil
	end
	local r = math.random()
	if r < Config.EVENT_SUPPLY then
		setSupply(true)
		toast(nil, "EVENT: a supply drop landed in the base")
	elseif r < Config.EVENT_SUPPLY + Config.EVENT_LEAK then
		setLeak(true)
		toast(nil, "EVENT: OXYGEN LEAK - seal the red vent in the base")
	elseif r < Config.EVENT_SUPPLY + Config.EVENT_LEAK + Config.EVENT_EGGS then
		toast(nil, "EVENT: egg rush - four eggs in the Cargo Bay today")
		return 4
	end
	return nil
end

local function refillCrates()
	for _, crate in crates do
		setCrateOpen(crate, false)
	end
	pedestalPrompt.Enabled = true
	World.setPedestal(true)
end

---------------------------------------------------------------- ship
local shipPrompt = world.shipBody:FindFirstChild("RepairPrompt") :: ProximityPrompt
local shipLabel = (world.shipBody:FindFirstChild("Status") :: BillboardGui):FindFirstChild("Label") :: TextLabel

local function refreshShip()
	local progress = state:GetAttribute("Ship") :: number
	shipLabel.Text = if progress >= 100 then "SHIP READY" else "SHIP " .. progress .. "%"
	shipPrompt.ActionText = if progress >= 100 then "LAUNCH" else "Repair (" .. Config.REPAIR_COST .. " scrap)"
end
state:GetAttributeChangedSignal("Ship"):Connect(refreshShip)
refreshShip()

shipPrompt.Triggered:Connect(function(player)
	if state:GetAttribute("Outcome") ~= "" then
		return
	end
	local progress = state:GetAttribute("Ship") :: number
	if progress >= 100 then
		state:SetAttribute("Outcome", "WIN")
		return
	end
	if (state:GetAttribute("Scrap") :: number) < Config.REPAIR_COST then
		toast(player, "Need " .. Config.REPAIR_COST .. " scrap")
		return
	end
	-- one tap spends all the scrap the team can use
	local steps =
		math.min((state:GetAttribute("Scrap") :: number) // Config.REPAIR_COST, (100 - progress) // Config.REPAIR_STEP)
	add("Scrap", -steps * Config.REPAIR_COST)
	state:SetAttribute("Ship", math.min(100, progress + steps * Config.REPAIR_STEP))
	toast(player, "Ship repaired +" .. steps * Config.REPAIR_STEP .. "%")
end)

---------------------------------------------------------------- players
local function onCharacter(player: Player)
	player:SetAttribute("Oxygen", 100)
	player:SetAttribute("Hunger", 100)
end

Players.PlayerAdded:Connect(function(player)
	player.CharacterAdded:Connect(function()
		onCharacter(player)
	end)
end)
for _, player in Players:GetPlayers() do
	player.CharacterAdded:Connect(function()
		onCharacter(player)
	end)
	onCharacter(player)
end

local lastAttack: { [Player]: number } = {}
Players.PlayerRemoving:Connect(function(player)
	lastAttack[player] = nil
end)

Eggs.init(workspace, toast)

Creatures.init(function(scrap: number)
	add("Scrap", scrap)
end)

actionRemote.OnServerEvent:Connect(function(player, action, value)
	local char = player.Character
	local hum = char and char:FindFirstChildOfClass("Humanoid")
	local root = char and char:FindFirstChild("HumanoidRootPart")
	if not (hum and root) or hum.Health <= 0 then
		return
	end
	if action == "Eat" then
		if (state:GetAttribute("Food") :: number) < 1 then
			toast(player, "No food left")
			return
		end
		add("Food", -1)
		player:SetAttribute("Hunger", math.min(100, (player:GetAttribute("Hunger") or 0) + Config.FOOD_RESTORE))
	elseif action == "Oxygen" then
		if (state:GetAttribute("Canisters") :: number) < 1 then
			toast(player, "No O2 canisters left")
			return
		end
		add("Canisters", -1)
		player:SetAttribute("Oxygen", math.min(100, (player:GetAttribute("Oxygen") or 0) + Config.CANISTER_RESTORE))
	elseif action == "Attack" then
		local now = os.clock()
		if now - (lastAttack[player] or 0) < Config.ATTACK_COOLDOWN then
			return
		end
		lastAttack[player] = now
		local damage = Config.ATTACK_DAMAGE + (state:GetAttribute("WeaponLevel") :: number) * Config.WEAPON_BONUS
		if Eggs.perk(player) == "ember" then
			damage *= 1.25
		end
		Creatures.hitNear((root :: BasePart).Position, damage)
	elseif action == "Buy" then
		if ((root :: BasePart).Position - TRADER).Magnitude > 30 then
			toast(player, "Too far from the trader")
			return
		end
		for _, item in Config.SHOP do
			if item.id == value then
				local level = if item.level then state:GetAttribute(item.level) :: number else 0
				if item.max and level >= item.max then
					toast(player, "Already at the maximum level")
					return
				end
				local cost = item.cost * (level + 1)
				if (state:GetAttribute("Scrap") :: number) < cost then
					toast(player, "Need " .. cost .. " scrap")
					return
				end
				add("Scrap", -cost)
				if item.level then
					state:SetAttribute(item.level, level + 1)
					if item.id == "armor" then
						Eggs.refreshStats()
					end
				end
				if item.id == "food" then
					add("Food", 1)
				elseif item.id == "o2" then
					add("Canisters", 1)
				elseif item.id == "medkit" then
					hum.Health = hum.MaxHealth
				end
				toast(player, "Bought " .. item.name)
				return
			end
		end
	elseif action == "EquipPet" then
		Eggs.equip(player, value)
	end
end)

-- Survival tick.
task.spawn(function()
	while true do
		task.wait(1)
		local night = state:GetAttribute("Phase") == "Night"
		for _, player in Players:GetPlayers() do
			local char = player.Character
			local hum = char and char:FindFirstChildOfClass("Humanoid")
			local root = char and char:FindFirstChild("HumanoidRootPart")
			if hum and root and hum.Health > 0 then
				local perk = Eggs.perk(player)
				local oxygen = player:GetAttribute("Oxygen") or 100
				local hunger = player:GetAttribute("Hunger") or 100
				if World.inBase((root :: BasePart).Position) then
					if state:GetAttribute("Leak") then
						oxygen -= Config.OXYGEN_DRAIN * 0.5
					else
						oxygen += if night then Config.OXYGEN_REFILL_NIGHT else Config.OXYGEN_REFILL_DAY
					end
				else
					oxygen -= Config.OXYGEN_DRAIN * (if perk == "frost" then 0.75 else 1)
				end
				hunger -= Config.HUNGER_DRAIN * (if perk == "moss" then 0.75 else 1)
				oxygen = math.clamp(oxygen, 0, 100)
				hunger = math.clamp(hunger, 0, 100)
				player:SetAttribute("Oxygen", oxygen)
				player:SetAttribute("Hunger", hunger)
				if oxygen <= 0 then
					hum:TakeDamage(Config.OXYGEN_DAMAGE)
				end
				if hunger <= 0 then
					hum:TakeDamage(Config.HUNGER_DAMAGE)
				end
			end
		end
	end
end)

---------------------------------------------------------------- day / night loop
local function runPhase(name: string, length: number): boolean
	state:SetAttribute("Phase", name)
	for t = length, 1, -1 do
		state:SetAttribute("TimeLeft", t)
		task.wait(1)
		if state:GetAttribute("Outcome") ~= "" then
			return false
		end
	end
	return true
end

while true do
	state:SetAttribute("Outcome", "")
	state:SetAttribute("Scrap", 0)
	state:SetAttribute("Food", 2)
	state:SetAttribute("Canisters", 1)
	state:SetAttribute("Ship", 0)
	state:SetAttribute("WeaponLevel", 0)
	state:SetAttribute("ArmorLevel", 0)
	Eggs.refreshStats()
	Eggs.reset()

	for day = 1, Config.TOTAL_DAYS do
		state:SetAttribute("Day", day)
		refillCrates()
		setLights(false)
		toast(nil, "DAY " .. day .. " - explore and repair the ship")
		task.wait(2.5)
		Eggs.spawnDaily(day, rollEvent(day))
		if not runPhase("Day", Config.DAY_LENGTH) then
			break
		end

		setLights(true)
		setSupply(false)
		toast(
			nil,
			if day % Config.BOSS_EVERY == 0
				then "NIGHT " .. day .. " - BOSS NIGHT"
				else "NIGHT " .. day .. " - they are coming"
		)
		Creatures.start(day)
		local survived = runPhase("Night", Config.NIGHT_LENGTH)
		Creatures.clear()
		if not survived then
			break
		end
		Eggs.onDawn()
	end

	if state:GetAttribute("Outcome") == "" then
		state:SetAttribute("Outcome", "LOSE")
	end
	task.wait(15)
	for _, player in Players:GetPlayers() do
		player:LoadCharacter()
	end
end
