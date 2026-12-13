-- Alien eggs: spawn in the warehouse each morning, incubate in the base for a
-- number of survived nights, hatch into pets that are saved to the account.
local DataStoreService = game:GetService("DataStoreService")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local Config = require(ReplicatedStorage.Shared.Config)
local Pets = require(ReplicatedStorage.Shared.Pets)
local Models = require(script.Parent.Models)

local Eggs = {}

-- owned[id] = copies hatched so far (see Pets.LEVEL_COPIES)
type Save = { owned: { [string]: number }, equipped: string? }
type Slot = { pad: Part, label: TextLabel, id: string?, nightsLeft: number, model: Instance? }

local SLOT_COUNT = 3
local EGGS_PER_DAY = 2

local store: DataStore? = nil
local saves: { [Player]: Save } = {}
local petModels: { [Player]: Model } = {}
local slots: { Slot } = {}
local eggFolder: Folder
local petFolder: Folder
local toast: (Player?, string) -> ()

---------------------------------------------------------------- saving
local function publish(player: Player)
	local save = saves[player]
	if not save then
		return
	end
	local owned = {}
	local copies = {}
	for _, id in Pets.order do
		if save.owned[id] then
			table.insert(owned, id)
			table.insert(copies, id .. ":" .. save.owned[id])
		end
	end
	player:SetAttribute("Pets", table.concat(owned, ","))
	player:SetAttribute("PetCopies", table.concat(copies, ","))
	player:SetAttribute("Pet", save.equipped or "")
end

local function kinds(save: Save): number
	local count = 0
	for _ in save.owned do
		count += 1
	end
	return count
end

-- Players whose save could not be read: never written, or the blank save would
-- replace the real one.
local unread: { [Player]: boolean } = setmetatable({}, { __mode = "k" }) :: any

local function persist(player: Player)
	local save = saves[player]
	if not (store and save) or unread[player] then
		return
	end
	-- "owned" (a list) is what builds before pet levels read; "copies" carries the counts
	local owned = {}
	local copies = {}
	for id, count in save.owned do
		table.insert(owned, id)
		copies[id] = count
	end
	local payload = { owned = owned, copies = copies, equipped = save.equipped }
	task.spawn(function()
		local ok, err = pcall(function()
			(store :: DataStore):SetAsync("u" .. player.UserId, payload)
		end)
		if not ok then
			warn("Pet save failed: " .. tostring(err))
		end
	end)
end

local function load(player: Player)
	local save: Save = { owned = {}, equipped = nil }
	if store then
		local ok, result
		for attempt = 1, 4 do
			ok, result = pcall(function()
				return (store :: DataStore):GetAsync("u" .. player.UserId)
			end)
			if ok or not player.Parent then
				break
			end
			task.wait(attempt * 2)
		end
		if not ok then
			unread[player] = true
			warn("Pets save could not be read: " .. tostring(result))
		end
		if ok and type(result) == "table" then
			for _, id in result.owned or {} do
				if Pets.info[id] then
					save.owned[id] = 1
				end
			end
			if type(result.copies) == "table" then
				for id, count in result.copies do
					if Pets.info[id] and type(count) == "number" then
						save.owned[id] = math.clamp(math.floor(count), 1, Pets.MAX_COPIES)
					end
				end
			end
			if result.equipped and save.owned[result.equipped] then
				save.equipped = result.equipped
			end
		end
	end
	if player.Parent then
		saves[player] = save
		publish(player)
	end
end

---------------------------------------------------------------- pets
local function applyStats(player: Player)
	local char = player.Character
	local hum = char and char:FindFirstChildOfClass("Humanoid")
	if not hum then
		return
	end
	local perk = Eggs.perk(player)
	hum.WalkSpeed = if perk == "void" then 19.2 else 16
	local state = game:GetService("ReplicatedStorage"):FindFirstChild("GameState")
	local armor = if state then (state:GetAttribute("ArmorLevel") or 0) else 0
	local save = saves[player]
	local collection = if save and kinds(save) >= Config.COLLECTION_HEALTH_KINDS then Config.COLLECTION_HEALTH else 0
	local maxHealth = (if perk == "crystal" then 130 else 100) + armor * Config.ARMOR_BONUS + collection
	if hum.MaxHealth ~= maxHealth then
		local wasFull = hum.Health >= hum.MaxHealth
		hum.MaxHealth = maxHealth
		if wasFull or hum.Health > maxHealth then
			hum.Health = maxHealth
		end
	end
end

local function refreshPet(player: Player)
	if petModels[player] then
		petModels[player]:Destroy()
		petModels[player] = nil
	end
	local id = Eggs.perk(player)
	if id then
		local char = player.Character
		local root = char and char:FindFirstChild("HumanoidRootPart") :: BasePart?
		local start = if root then root.Position else Vector3.new(8, 3, 16)
		local model = Models.place("pet_" .. id, CFrame.new(start.X + 2.5, 0, start.Z + 2), petFolder)
		-- the player may have changed pet or left while the model loaded
		if model and player.Parent and Eggs.perk(player) == id and not petModels[player] then
			petModels[player] = model
		elseif model then
			model:Destroy()
		end
	end
	applyStats(player)
end

-- Re-applies health and speed to everyone (after an armor upgrade or a new run).
function Eggs.refreshStats()
	for _, player in Players:GetPlayers() do
		applyStats(player)
	end
end

function Eggs.perk(player: Player): string?
	local save = saves[player]
	return save and save.equipped
end

function Eggs.equip(player: Player, id: any)
	local save = saves[player]
	if not save or type(id) ~= "string" then
		return
	end
	if id == "" or id == save.equipped then
		save.equipped = nil
	elseif save.owned[id] then
		save.equipped = id
	else
		return
	end
	publish(player)
	persist(player)
	refreshPet(player)
end

---------------------------------------------------------------- incubator
local function setSlotLabel(slot: Slot)
	if slot.id then
		local info = Pets.info[slot.id]
		slot.label.Text = info.egg .. "\n" .. slot.nightsLeft .. (if slot.nightsLeft == 1 then " night" else " nights")
		slot.label.TextColor3 = Pets.rarityColor[info.rarity]
	else
		slot.label.Text = "EMPTY"
		slot.label.TextColor3 = Color3.fromRGB(150, 160, 175)
	end
end

local function clearSlot(slot: Slot)
	if slot.model then
		slot.model:Destroy()
	end
	slot.model = nil
	slot.id = nil
	setSlotLabel(slot)
end

local function buildIncubator(parent: Instance)
	local title = Instance.new("Part")
	title.Name = "IncubatorSign"
	title.Anchored = true
	title.CanCollide = false
	title.Size = Vector3.new(22, 3, 0.4)
	local south = Config.BASE.cz + Config.BASE.sz / 2
	title.Position = Vector3.new(14, 11.5, south - 1.4)
	title.Color = Color3.fromRGB(14, 16, 22)
	title.Parent = parent
	local gui = Instance.new("SurfaceGui")
	gui.Face = Enum.NormalId.Front
	gui.LightInfluence = 0
	gui.SizingMode = Enum.SurfaceGuiSizingMode.FixedSize
	gui.CanvasSize = Vector2.new(550, 75)
	gui.Parent = title
	local text = Instance.new("TextLabel")
	text.Size = UDim2.fromScale(1, 1)
	text.BackgroundTransparency = 1
	text.TextScaled = true
	text.Font = Enum.Font.GothamBold
	text.TextColor3 = Color3.fromRGB(255, 120, 220)
	text.Text = "EGG INCUBATOR"
	text.Parent = gui

	for i = 1, SLOT_COUNT do
		local x = 6 + (i - 1) * 8
		local pad = Instance.new("Part")
		pad.Name = "IncubatorPad"
		pad.Anchored = true
		pad.Size = Vector3.new(5, 1.2, 5)
		pad.Position = Vector3.new(x, 0.6, south - 5.5)
		pad.Color = Color3.fromRGB(38, 42, 52)
		pad.Material = Enum.Material.Metal
		pad.Parent = parent
		local glow = Instance.new("Part")
		glow.Name = "IncubatorRing"
		glow.Anchored = true
		glow.CanCollide = false
		glow.Size = Vector3.new(4, 0.2, 4)
		glow.Position = Vector3.new(x, 1.25, south - 5.5)
		glow.Color = Color3.fromRGB(255, 120, 220)
		glow.Material = Enum.Material.Neon
		glow.Parent = parent

		local board = Instance.new("BillboardGui")
		board.Size = UDim2.fromScale(7, 2.4)
		board.StudsOffset = Vector3.new(0, 6, 0)
		board.MaxDistance = 70
		board.Parent = pad
		local label = Instance.new("TextLabel")
		label.Size = UDim2.fromScale(1, 1)
		label.BackgroundTransparency = 1
		label.TextScaled = true
		label.Font = Enum.Font.GothamBold
		label.TextStrokeTransparency = 0.3
		label.Parent = board

		local slot: Slot = { pad = pad, label = label, id = nil, nightsLeft = 0, model = nil }
		setSlotLabel(slot)
		table.insert(slots, slot)
	end
end

local function incubate(id: string): boolean
	for _, slot in slots do
		if not slot.id then
			slot.id = id
			slot.nightsLeft = Pets.info[id].nights
			setSlotLabel(slot)
			task.spawn(function()
				local model =
					Models.place("egg_" .. id, CFrame.new(slot.pad.Position.X, 1.3, slot.pad.Position.Z), eggFolder)
				if model and slot.id == id and not slot.model then
					slot.model = model
				elseif model then
					model:Destroy()
				end
			end)
			return true
		end
	end
	return false
end

---------------------------------------------------------------- eggs in the world
local function rollEgg(day: number): string
	local total = 0
	local weights = {}
	for _, id in Pets.order do
		local info = Pets.info[id]
		-- rarer eggs get a little more likely as the days go by
		local w = if info.rarity == "Common" then info.weight else info.weight * (1 + day * 0.06)
		weights[id] = w
		total += w
	end
	local pick = math.random() * total
	for _, id in Pets.order do
		pick -= weights[id]
		if pick <= 0 then
			return id
		end
	end
	return "moss"
end

-- A rare (or better) egg handed over by an event: the trader ship or the secret room.
-- Returns the egg's name, or nil when the incubator has no free slot.
function Eggs.grantRare(): string?
	local pool = {}
	local total = 0
	for _, id in Pets.order do
		if Pets.info[id].rarity ~= "Common" then
			table.insert(pool, id)
			total += Pets.info[id].weight
		end
	end
	local pick = math.random() * total
	local chosen = pool[1]
	for _, id in pool do
		pick -= Pets.info[id].weight
		if pick <= 0 then
			chosen = id
			break
		end
	end
	if incubate(chosen) then
		return Pets.info[chosen].egg
	end
	return nil
end

local function spawnEgg(id: string, pos: Vector3)
	local info = Pets.info[id]
	local holder = Instance.new("Model")
	holder.Name = "Egg"
	local hit = Instance.new("Part")
	hit.Name = "Hit"
	hit.Anchored = true
	hit.CanCollide = false
	hit.Size = Vector3.new(3, 3, 3)
	hit.Position = Vector3.new(pos.X, 1.5, pos.Z)
	hit.Parent = holder
	local light = Instance.new("PointLight")
	light.Color = info.color
	light.Range = 16
	light.Brightness = 1.2
	light.Parent = hit
	local prompt = Instance.new("ProximityPrompt")
	prompt.ObjectText = info.egg .. " (" .. info.rarity .. ")"
	prompt.ActionText = "Take to incubator"
	prompt.HoldDuration = 0 -- one tap: holding was easy to miss on a phone
	prompt.MaxActivationDistance = 11
	prompt.RequiresLineOfSight = false
	-- two things close together (a crate next to an egg) both show their button
	prompt.Exclusivity = Enum.ProximityPromptExclusivity.AlwaysShow
	prompt.Parent = hit
	holder.Parent = eggFolder

	local model = Models.place("egg_" .. id, CFrame.new(pos.X, 0, pos.Z), holder)
	if not holder.Parent then
		return -- cleared while the model loaded
	end
	hit.Transparency = if model then 1 else 0
	if not model then
		hit.Shape = Enum.PartType.Ball
		hit.Material = Enum.Material.Neon
		hit.Color = info.color
	end

	prompt.Triggered:Connect(function(player)
		if not holder.Parent then
			return
		end
		if incubate(id) then
			holder:Destroy()
			toast(
				nil,
				player.DisplayName
					.. " found a "
					.. info.egg
					.. "! Survive "
					.. info.nights
					.. (if info.nights == 1 then " night" else " nights")
					.. " to hatch it"
			)
		else
			-- no free slot: the egg is broken down for scrap instead of lying there untakeable
			holder:Destroy()
			local state = game:GetService("ReplicatedStorage"):FindFirstChild("GameState")
			if state then
				state:SetAttribute("Scrap", (state:GetAttribute("Scrap") or 0) + Config.EGG_SALVAGE_SCRAP)
			end
			toast(player, "The incubator is full: egg salvaged for +" .. Config.EGG_SALVAGE_SCRAP .. " Scrap")
		end
	end)
end

local function clearWorldEggs()
	for _, child in eggFolder:GetChildren() do
		if child.Name == "Egg" then
			child:Destroy()
		end
	end
end

function Eggs.spawnDaily(day: number, count: number?)
	clearWorldEggs()
	local wh = Config.WAREHOUSE
	local spots = {}
	for _, dx in { -19, 3, 25 } do
		for _, z in { -10, 10 } do
			table.insert(spots, Vector3.new(wh.cx + dx, 0, z))
		end
	end
	table.insert(spots, Vector3.new(wh.cx + 36, 0, 9))
	for _ = 1, count or EGGS_PER_DAY do
		local pos = table.remove(spots, math.random(1, #spots)) :: Vector3
		task.spawn(spawnEgg, rollEgg(day), pos)
	end
end

-- Call after a night was survived.
function Eggs.onDawn()
	for _, slot in slots do
		if slot.id then
			slot.nightsLeft -= 1
			if slot.nightsLeft <= 0 then
				local id = slot.id
				local info = Pets.info[id]
				clearSlot(slot)
				-- every hatch is one more copy of that pet for each player, up to its top level
				local anyGain = false
				for _, player in Players:GetPlayers() do
					local save = saves[player]
					if save and (save.owned[id] or 0) < Pets.MAX_COPIES then
						anyGain = true
					end
				end
				if not anyGain then
					-- nobody gains anything: pay the team instead
					local state = game:GetService("ReplicatedStorage"):FindFirstChild("GameState")
					if state then
						state:SetAttribute("Scrap", (state:GetAttribute("Scrap") or 0) + Config.DUPLICATE_SCRAP)
					end
				end
				for _, player in Players:GetPlayers() do
					local save = saves[player]
					if save then
						local before = save.owned[id] or 0
						local kindsBefore = kinds(save)
						local after = math.min(Pets.MAX_COPIES, before + 1)
						save.owned[id] = after
						local equipNow = save.equipped == nil
						if equipNow then
							save.equipped = id
						end
						publish(player)
						persist(player)
						if equipNow then
							task.spawn(refreshPet, player)
						else
							applyStats(player)
						end
						local what: string
						if before == 0 then
							what = " joined your collection"
						elseif after == before then
							what = if anyGain
								then " (top level)"
								else " (top level): +" .. Config.DUPLICATE_SCRAP .. " scrap"
						elseif Pets.level(after) > Pets.level(before) then
							what = " grew to level " .. Pets.level(after)
						else
							what = ": "
								.. after
								.. "/"
								.. (Pets.nextAt(after) :: number)
								.. " copies to level "
								.. (Pets.level(after) + 1)
						end
						toast(player, info.egg .. " hatched! " .. info.name .. what)
						local kindsNow = kinds(save)
						if kindsNow > kindsBefore and kindsNow == Config.COLLECTION_HEALTH_KINDS then
							toast(
								player,
								kindsNow
									.. " kinds of pet collected: +"
									.. Config.COLLECTION_HEALTH
									.. " max health for good"
							)
						elseif kindsNow > kindsBefore and kindsNow == #Pets.order then
							toast(player, "All " .. kindsNow .. " kinds of pet collected: your pet zaps twice as fast")
						end
					end
				end
			else
				setSlotLabel(slot)
			end
		end
	end
end

function Eggs.reset()
	clearWorldEggs()
	for _, slot in slots do
		clearSlot(slot)
	end
end

-- Pets fight: every few seconds the equipped pet zaps the nearest alien near its
-- owner, for damage by rarity. A thin beam shows the shot.
local function zap(from: Vector3, to: Vector3, color: Color3)
	local length = (to - from).Magnitude
	local beam = Instance.new("Part")
	beam.Name = "PetZap"
	beam.Anchored = true
	beam.CanCollide = false
	beam.CanQuery = false
	beam.CastShadow = false
	beam.Material = Enum.Material.Neon
	beam.Color = color
	beam.Size = Vector3.new(0.35, 0.35, length)
	beam.CFrame = CFrame.lookAt(from, to) * CFrame.new(0, 0, -length / 2)
	beam.Parent = workspace
	game:GetService("Debris"):AddItem(beam, 0.15)
end

local function petAttacks(creatures: any)
	local nextShot: { [Player]: number } = {}
	while true do
		task.wait(0.25)
		local now = os.clock()
		for player, model in petModels do
			local char = player.Character
			local hum = char and char:FindFirstChildOfClass("Humanoid")
			local root = char and char:FindFirstChild("HumanoidRootPart") :: BasePart?
			local id = Eggs.perk(player)
			if id and model.Parent and hum and root and hum.Health > 0 and now >= (nextShot[player] or 0) then
				local target = creatures.nearest(root.Position, Config.PET_RANGE)
				if target then
					local save = saves[player]
					local full = save ~= nil and kinds(save) >= #Pets.order
					nextShot[player] = now + Config.PET_ATTACK_EVERY * (if full then Config.COLLECTION_FULL_ZAP else 1)
					local info = Pets.info[id]
					local level = math.max(1, Pets.level(if save then save.owned[id] or 1 else 1))
					local from = model:GetPivot().Position + Vector3.new(0, 1.5, 0)
					zap(from, target:GetPivot().Position, info.color)
					creatures.damage(
						target,
						(Config.PET_DAMAGE[info.rarity] or 10) * Pets.LEVEL_DAMAGE[level],
						from,
						false
					)
				end
			end
		end
		for player in nextShot do
			if not player.Parent then
				nextShot[player] = nil
			end
		end
	end
end

function Eggs.init(parent: Instance, toastFn: (Player?, string) -> (), creatures: any)
	toast = toastFn
	task.spawn(petAttacks, creatures)
	eggFolder = Instance.new("Folder")
	eggFolder.Name = "Eggs"
	eggFolder.Parent = workspace
	petFolder = Instance.new("Folder")
	petFolder.Name = "Pets"
	petFolder.Parent = workspace
	buildIncubator(parent)

	local ok, result = pcall(function()
		return DataStoreService:GetDataStore("SZPets_v1")
	end)
	if ok and RunService:IsStudio() then
		-- Studio play tests have no DataStore access: pets last for the session only
	elseif ok then
		store = result
	else
		warn("Pet saving is unavailable: " .. tostring(result))
	end

	local function onPlayer(player: Player)
		player.CharacterAdded:Connect(function()
			task.wait(0.5)
			refreshPet(player)
		end)
		load(player)
		refreshPet(player)
	end
	Players.PlayerAdded:Connect(onPlayer)
	for _, player in Players:GetPlayers() do
		task.spawn(onPlayer, player)
	end
	Players.PlayerRemoving:Connect(function(player)
		if petModels[player] then
			petModels[player]:Destroy()
		end
		petModels[player] = nil
		saves[player] = nil
	end)

	-- Pets trot beside their owner.
	RunService.Heartbeat:Connect(function(dt)
		local bob = math.sin(os.clock() * 4) * 0.12 + 0.12
		for player, model in petModels do
			local char = player.Character
			local root = char and char:FindFirstChild("HumanoidRootPart") :: BasePart?
			if root then
				local look = root.CFrame.LookVector
				local flat = Vector3.new(look.X, 0, look.Z)
				if flat.Magnitude < 0.01 then
					flat = Vector3.new(0, 0, -1)
				end
				flat = flat.Unit
				local right = Vector3.new(-flat.Z, 0, flat.X)
				local goalPos = Vector3.new(root.Position.X, bob, root.Position.Z) + right * 2.8 - flat * 1.5
				local goal = CFrame.lookAt(goalPos, goalPos + flat)
				model:PivotTo(model:GetPivot():Lerp(goal, math.min(1, dt * 7)))
			end
		end
	end)
end

return Eggs
