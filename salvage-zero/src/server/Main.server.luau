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
local Events = require(script.Parent.Events)
local Defenses = require(script.Parent.Defenses)
local Progress = require(script.Parent.Progress)

-- Shared state, replicated to clients through attributes.
local state = Instance.new("Folder")
state.Name = "GameState"
for name, value in
	{
		Day = 1,
		Phase = "Day",
		TimeLeft = Config.DAY_LENGTH,
		Scrap = 0,
		Food = Config.START_FOOD,
		Canisters = Config.START_CANISTERS,
		Ship = 0,
		Outcome = "",
		LastError = "",
		WeaponLevel = 0,
		ArmorLevel = 0,
		BossHealth = 0,
		BossMax = 0,
		Lives = Config.START_LIVES, -- shared by the team
		Launch = 0, -- seconds left of the launch countdown (0 = not launching)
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
Players.RespawnTime = Config.RESPAWN_TIME

-- No free health regeneration: an empty script named Health replaces Roblox's
-- default one. Healing comes from the base by day, dawn, and medkits.
do
	local starter = game:GetService("StarterPlayer"):FindFirstChildOfClass("StarterCharacterScripts")
	if starter and not starter:FindFirstChild("Health") then
		local blank = Instance.new("Script")
		blank.Name = "Health"
		blank.Parent = starter
	end
end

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

local function lootCrate(pos: Vector3, med: boolean)
	local crate = World.makeCrate(pos)
	local prompt = Instance.new("ProximityPrompt")
	prompt.ObjectText = if med then "Medical Crate" else "Supply Crate"
	prompt.ActionText = "Open"
	prompt.HoldDuration = 0 -- one tap: holding was easy to miss on a phone
	prompt.MaxActivationDistance = 11
	prompt.RequiresLineOfSight = false
	-- two things close together (a crate next to an egg) both show their button
	prompt.Exclusivity = Enum.ProximityPromptExclusivity.AlwaysShow
	prompt.Parent = crate
	prompt.Triggered:Connect(function(player)
		if crate:GetAttribute("Open") then
			return
		end
		setCrateOpen(crate, true)
		local crowd = 1 + math.max(0, #Players:GetPlayers() - 1) * Config.CRATE_PER_EXTRA_PLAYER
		local scrap = math.floor(math.random(Config.CRATE_SCRAP_MIN, Config.CRATE_SCRAP_MAX) * crowd + 0.5)
		if Eggs.perk(player) == "star" then
			scrap = math.floor(scrap * 1.5)
		end
		add("Scrap", scrap)
		local text = "+" .. scrap .. " Scrap"
		-- a medical crate always holds food or oxygen
		local roll = math.random()
		if (med and roll < 0.5) or (not med and math.random() < Config.CRATE_FOOD_CHANCE * crowd) then
			add("Food", 1)
			text ..= "  +1 Food"
		end
		if (med and roll >= 0.5) or (not med and math.random() < Config.CRATE_O2_CHANCE * crowd) then
			add("Canisters", 1)
			text ..= "  +1 O2"
		end
		toast(player, text)
	end)
	table.insert(crates, crate)
end
for _, pos in world.cratePositions do
	lootCrate(pos, false)
end
for _, pos in world.medCratePositions do
	lootCrate(pos, true)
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
	-- two things close together (a crate next to an egg) both show their button
	prompt.Exclusivity = Enum.ProximityPromptExclusivity.AlwaysShow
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
local traderPrompt = promptSpot(TRADER, "Trader", "Trade")
traderPrompt.Triggered:Connect(function(player)
	shopRemote:FireClient(player)
end)
-- A floating SHOP label, seen through walls, so the stall can be found from anywhere.
do
	local board = Instance.new("BillboardGui")
	board.Size = UDim2.fromOffset(120, 44)
	board.StudsOffset = Vector3.new(0, 9, 0)
	board.AlwaysOnTop = true
	board.MaxDistance = 260
	board.Parent = traderPrompt.Parent
	local text = Instance.new("TextLabel")
	text.Size = UDim2.fromScale(1, 1)
	text.BackgroundColor3 = Color3.fromRGB(120, 60, 200)
	text.BackgroundTransparency = 0.25
	text.TextColor3 = Color3.new(1, 1, 1)
	text.Font = Enum.Font.GothamBold
	text.TextScaled = true
	text.Text = "SHOP"
	text.Parent = board
	local round = Instance.new("UICorner")
	round.CornerRadius = UDim.new(0, 10)
	round.Parent = text
end

-- Medical Bay: the team unlocks the door once per run; inside, each player can heal
-- once a day and the team can grow one clone (a life) a day.
local medPrompt = promptSpot(World.MED_DOOR, "Medical Bay", "Unlock (" .. Config.MEDBAY_COST .. " scrap)")
local function setMedOpen(open: boolean)
	state:SetAttribute("MedOpen", open)
	medPrompt.Enabled = not open
	World.setMedDoor(open)
end
medPrompt.Triggered:Connect(function(player)
	if state:GetAttribute("MedOpen") then
		return
	end
	if (state:GetAttribute("Scrap") :: number) < Config.MEDBAY_COST then
		toast(player, "Need " .. Config.MEDBAY_COST .. " scrap to unlock the Medical Bay")
		return
	end
	add("Scrap", -Config.MEDBAY_COST)
	setMedOpen(true)
	toast(nil, player.DisplayName .. " unlocked the MEDICAL BAY: free healing, a clone vat and medical crates")
end)

local healedOn: { [Player]: number } = {}
promptSpot(World.MED_STATION, "Med Station", "Heal").Triggered:Connect(function(player)
	local hum = player.Character and player.Character:FindFirstChildOfClass("Humanoid")
	if not (hum and hum.Health > 0) then
		return
	end
	local today = state:GetAttribute("Day") :: number
	if healedOn[player] == today then
		toast(player, "The med station is recharging: one heal each per day")
		return
	end
	healedOn[player] = today
	hum.Health = hum.MaxHealth
	toast(player, "Fully healed")
end)

local clonedOn = 0
promptSpot(World.MED_VAT, "Clone Vat", "Grow a clone: +1 life (" .. Config.CLONE_COST .. " scrap)").Triggered:Connect(
	function(player)
		local today = state:GetAttribute("Day") :: number
		if clonedOn == today then
			toast(player, "The vat needs a day to grow the next clone")
			return
		end
		if (state:GetAttribute("Scrap") :: number) < Config.CLONE_COST then
			toast(player, "Need " .. Config.CLONE_COST .. " scrap")
			return
		end
		clonedOn = today
		add("Scrap", -Config.CLONE_COST)
		add("Lives", 1)
		toast(nil, player.DisplayName .. " grew a clone: +1 team life")
	end
)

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
	local launch = state:GetAttribute("Launch") :: number
	shipLabel.Text = if launch > 0
		then "LAUNCH IN " .. launch
		elseif progress >= 100 then "SHIP READY"
		else "SHIP " .. progress .. "%"
	shipPrompt.ActionText = if progress >= 100 then "LAUNCH" else "Repair (" .. Config.REPAIR_COST .. " scrap)"
	shipPrompt.Enabled = launch == 0
end
state:GetAttributeChangedSignal("Ship"):Connect(refreshShip)
state:GetAttributeChangedSignal("Launch"):Connect(refreshShip)
refreshShip()

local function anyoneStanding(): boolean
	for _, player in Players:GetPlayers() do
		local char = player.Character
		local hum = char and char:FindFirstChildOfClass("Humanoid")
		if hum and hum.Health > 0 then
			return true
		end
	end
	return false
end

-- LAUNCH: the engines need LAUNCH_TIME seconds to warm up, and the aliens swarm
-- the team meanwhile. Survive the countdown to escape; if the whole team is
-- knocked out at once the launch is aborted and has to be started again.
local function startLaunch()
	state:SetAttribute("Launch", Config.LAUNCH_TIME)
	toast(nil, "ENGINES WARMING UP - defend the ship for " .. Config.LAUNCH_TIME .. " seconds!")
	Creatures.setSiege(true)
	task.spawn(function()
		for t = Config.LAUNCH_TIME, 1, -1 do
			state:SetAttribute("Launch", t)
			task.wait(1)
			if state:GetAttribute("Outcome") ~= "" then
				break
			end
			if not anyoneStanding() then
				Creatures.setSiege(false)
				state:SetAttribute("Launch", 0)
				if state:GetAttribute("Phase") == "Day" then
					Creatures.clear()
				end
				toast(nil, "LAUNCH ABORTED - the whole team was knocked out. Press LAUNCH to try again")
				return
			end
		end
		Creatures.setSiege(false)
		state:SetAttribute("Launch", 0)
		if state:GetAttribute("Outcome") == "" then
			state:SetAttribute("Outcome", "WIN")
		end
	end)
end

shipPrompt.Triggered:Connect(function(player)
	if state:GetAttribute("Outcome") ~= "" or (state:GetAttribute("Launch") :: number) > 0 then
		return
	end
	local progress = state:GetAttribute("Ship") :: number
	if progress >= 100 then
		startLaunch()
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
-- Knocked out: the player lies where they fell. A teammate can revive them there
-- (free). Otherwise they come back at the base after a wait, which costs the team
-- one shared life and part of its scrap. With no lives left a fallen player waits
-- for a teammate or for dawn; if nobody is standing then, the run is lost.
Players.CharacterAutoLoads = false

type Down = { pos: Vector3, beacon: Part?, revivedBy: Player? }
local down: { [Player]: Down } = {}
local reviving: { [Player]: boolean } = {}

local function clearDown(player: Player)
	local entry = down[player]
	if entry and entry.beacon then
		entry.beacon:Destroy()
	end
	down[player] = nil
	player:SetAttribute("Down", 0)
	player:SetAttribute("DownLast", false)
end

-- New character at the base, or where the player fell (a revive: half health,
-- oxygen and hunger are kept).
local function respawn(player: Player, at: Vector3?)
	if not player.Parent then
		return
	end
	reviving[player] = at ~= nil
	local ok, err = pcall(function()
		player:LoadCharacter()
	end)
	if not ok then
		warn("Respawn failed: " .. tostring(err))
		return
	end
	local char = player.Character
	if at and char then
		char:PivotTo(CFrame.new(at + Vector3.new(0, 1, 0)))
		task.wait(0.8) -- after Eggs has set the max health
		local hum = char:FindFirstChildOfClass("Humanoid")
		if hum and hum.Health > 0 then
			hum.Health = hum.MaxHealth * Config.REVIVE_HEALTH
		end
	end
end

local function onDied(player: Player, char: Model)
	if down[player] or state:GetAttribute("Outcome") ~= "" then
		return -- (after the run ends everybody gets a new character anyway)
	end
	local root = char:FindFirstChild("HumanoidRootPart") :: BasePart?
	local pos = if root then Vector3.new(root.Position.X, 3, root.Position.Z) else Vector3.new(Config.BASE.cx, 3, 0)
	local entry: Down = { pos = pos }
	down[player] = entry
	local others = #Players:GetPlayers() > 1
	local window = if others then Config.REVIVE_WINDOW else Config.RESPAWN_TIME
	if others then
		local beacon = World.part({
			Name = "DownBeacon",
			Size = Vector3.new(1.2, 12, 1.2),
			Position = pos + Vector3.new(0, 4, 0),
			Color = Color3.fromRGB(90, 255, 140),
			Material = Enum.Material.Neon,
			Transparency = 0.35,
			CanCollide = false,
			CanQuery = false,
		})
		local prompt = Instance.new("ProximityPrompt")
		prompt.ObjectText = player.DisplayName
		prompt.ActionText = "Revive"
		prompt.HoldDuration = 0
		prompt.MaxActivationDistance = 12
		prompt.RequiresLineOfSight = false
		prompt.Parent = beacon
		prompt.Triggered:Connect(function(helper)
			local hum = helper.Character and helper.Character:FindFirstChildOfClass("Humanoid")
			if helper ~= player and hum and hum.Health > 0 then
				entry.revivedBy = helper
			end
		end)
		entry.beacon = beacon
		toast(nil, player.DisplayName .. " is down! Revive them at the green beam within " .. window .. " s")
	else
		toast(
			player,
			if (state:GetAttribute("Lives") :: number) > 0
				then "You were knocked out! Back in " .. window .. " s"
				else "You were knocked out with no lives left!"
		)
	end

	local waited = 0
	while down[player] == entry and player.Parent do
		if state:GetAttribute("Outcome") ~= "" then
			break
		end
		local helper = entry.revivedBy
		if helper then
			clearDown(player)
			toast(nil, helper.DisplayName .. " revived " .. player.DisplayName)
			respawn(player, pos)
			return
		end
		if waited >= window then
			local lives = state:GetAttribute("Lives") :: number
			if lives > 0 then
				local lost = math.floor((state:GetAttribute("Scrap") :: number) * Config.DEATH_SCRAP_FRACTION)
				state:SetAttribute("Lives", lives - 1)
				add("Scrap", -lost)
				clearDown(player)
				toast(
					nil,
					player.DisplayName
						.. " is back at the base: -1 life ("
						.. (lives - 1)
						.. " left), the team dropped "
						.. lost
						.. " scrap"
				)
				respawn(player, nil)
				return
			elseif not anyoneStanding() then
				toast(nil, "The whole crew is down and no lives are left")
				state:SetAttribute("Outcome", "LOSE")
				break
			end
			-- no lives left: wait for a teammate or for dawn
			player:SetAttribute("Down", -1)
		else
			player:SetAttribute("Down", math.ceil(window - waited))
			-- the HUD warns when this countdown ends the run instead of a respawn
			player:SetAttribute("DownLast", state:GetAttribute("Lives") == 0 and not anyoneStanding())
		end
		task.wait(0.25)
		waited += 0.25
	end
	if down[player] == entry then
		clearDown(player)
	end
end

-- Dawn: everyone still down gets up at the base, free.
local function reviveAll()
	for player in down do
		clearDown(player)
		task.spawn(respawn, player, nil)
	end
end

local function onCharacter(player: Player, char: Model)
	if reviving[player] then
		player:SetAttribute("Oxygen", math.max(30, player:GetAttribute("Oxygen") or 0))
		player:SetAttribute("Hunger", math.max(30, player:GetAttribute("Hunger") or 0))
	else
		player:SetAttribute("Oxygen", 100)
		player:SetAttribute("Hunger", 100)
	end
	reviving[player] = nil
	local hum = char:WaitForChild("Humanoid", 10) :: Humanoid?
	if hum then
		hum.Died:Connect(function()
			onDied(player, char)
		end)
	end
end

local function watch(player: Player)
	player:SetAttribute("Down", 0)
	player.CharacterAdded:Connect(function(char)
		onCharacter(player, char)
	end)
	if player.Character then
		task.spawn(onCharacter, player, player.Character)
	else
		task.spawn(respawn, player, nil)
	end
end
Players.PlayerAdded:Connect(watch)
for _, player in Players:GetPlayers() do
	watch(player)
end
Players.PlayerRemoving:Connect(function(player)
	clearDown(player)
	reviving[player] = nil
end)

local lastAttack: { [Player]: number } = {}
Players.PlayerRemoving:Connect(function(player)
	lastAttack[player] = nil
end)

Creatures.init(function(scrap: number, kind: string)
	add("Scrap", scrap)
	if kind == "boss" then
		add("Lives", Config.BOSS_LIFE)
	end
	Events.onKilled(kind, scrap)
end)

Eggs.init(workspace, toast, Creatures)
Defenses.init({ state = state, add = add, toast = toast, World = World, Creatures = Creatures })
Progress.init(state, toast)

Events.init({
	state = state,
	add = add,
	toast = toast,
	World = World,
	Creatures = Creatures,
	Eggs = Eggs,
})

actionRemote.OnServerEvent:Connect(function(player, action, value)
	local char = player.Character
	local hum = char and char:FindFirstChildOfClass("Humanoid")
	local root = char and char:FindFirstChild("HumanoidRootPart")
	if not (hum and root) or hum.Health <= 0 then
		return
	end
	if action == "Eat" then
		if (state:GetAttribute("Food") :: number) < 1 then
			toast(player, "No food left - buy some at the trader")
			return
		end
		add("Food", -1)
		player:SetAttribute("Hunger", math.min(100, (player:GetAttribute("Hunger") or 0) + Config.FOOD_RESTORE))
	elseif action == "Oxygen" then
		if (state:GetAttribute("Canisters") :: number) < 1 then
			toast(player, "No O2 canisters left - buy some at the trader")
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
		if Creatures.hitNear((root :: BasePart).Position, damage) == 0 then
			Defenses.shoot((root :: BasePart).Position, (damage - Config.ATTACK_DAMAGE) / 2)
		end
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
				local inBase = World.inBase((root :: BasePart).Position)
				if inBase then
					if state:GetAttribute("Leak") then
						oxygen -= Config.OXYGEN_DRAIN * 0.5
					else
						oxygen += if night then Config.OXYGEN_REFILL_NIGHT else Config.OXYGEN_REFILL_DAY
					end
					if not night then
						hum.Health = math.min(hum.MaxHealth, hum.Health + Config.REGEN_IN_BASE_DAY)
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

local function healAll(fraction: number)
	for _, player in Players:GetPlayers() do
		local char = player.Character
		local hum = char and char:FindFirstChildOfClass("Humanoid")
		if hum and hum.Health > 0 then
			hum.Health = math.min(hum.MaxHealth, hum.Health + hum.MaxHealth * fraction)
		end
	end
end

while true do
	state:SetAttribute("Outcome", "")
	state:SetAttribute("Scrap", 0)
	state:SetAttribute("Food", Config.START_FOOD)
	state:SetAttribute("Canisters", Config.START_CANISTERS)
	state:SetAttribute("Ship", 0)
	state:SetAttribute("Launch", 0)
	state:SetAttribute("Lives", Config.START_LIVES)
	setMedOpen(false)
	clonedOn = 0
	healedOn = {}
	state:SetAttribute("WeaponLevel", 0)
	state:SetAttribute("ArmorLevel", 0)
	Eggs.refreshStats()
	Eggs.reset()
	Events.reset()
	Defenses.reset()
	Progress.startRun()

	for day = 1, Config.TOTAL_DAYS do
		state:SetAttribute("Day", day)
		-- the phase flips with the day number, so the HUD never shows "Day 2, Night"
		state:SetAttribute("Phase", "Day")
		state:SetAttribute("TimeLeft", Config.DAY_LENGTH)
		Creatures.setDay(day)
		refillCrates()
		setLights(false)
		toast(nil, "DAY " .. day .. " of " .. Config.TOTAL_DAYS .. " - loot, repair, get ready")
		task.wait(2.5)
		Eggs.spawnDaily(day, Events.startDay(day))
		if day == 2 and not state:GetAttribute("MedOpen") then
			task.delay(
				9,
				toast,
				nil,
				"TIP: the door in the Cargo Bay's east wall opens the Medical Bay (" .. Config.MEDBAY_COST .. " scrap)"
			)
		end
		if not runPhase("Day", Config.DAY_LENGTH) then
			break
		end

		Events.endDay()
		setLights(true)
		toast(
			nil,
			if day % Config.BOSS_EVERY == 0
				then "NIGHT " .. day .. " - BOSS NIGHT"
				else "NIGHT " .. day .. " - they are coming"
		)
		Creatures.start(day)
		local survived = runPhase("Night", Config.NIGHT_LENGTH)
		if survived and day == Config.TOTAL_DAYS and (state:GetAttribute("Launch") :: number) > 0 then
			-- last night is over but the engines are almost ready: let the countdown finish
			while (state:GetAttribute("Launch") :: number) > 0 and state:GetAttribute("Outcome") == "" do
				task.wait(0.5)
			end
		end
		Creatures.clear()
		if state:GetAttribute("Outcome") ~= "" then
			break
		end
		Eggs.onDawn()
		healAll(Config.DAWN_HEAL)
		reviveAll()
	end

	Creatures.setSiege(false)
	Creatures.clear()
	Creatures.removeKind("robot")
	if state:GetAttribute("Outcome") == "" then
		state:SetAttribute("Outcome", "LOSE")
	end
	Progress.finishRun(state:GetAttribute("Day") :: number, state:GetAttribute("Outcome") == "WIN")
	task.wait(15)
	for _, player in Players:GetPlayers() do
		clearDown(player)
		task.spawn(respawn, player, nil)
	end
	task.wait(1)
end
