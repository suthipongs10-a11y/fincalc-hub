-- Daily events: something to do every day. Each one shows up in GameState
-- attributes so the HUD can announce it and say what to do:
--   Events   = today's event ids, comma separated (the HUD banner watches it)
--   Leak, SupplyUp, RobotAlive, MeteorsActive = booleans
--   Chunks   = meteor chunks still lying around
--   Survivor = "" | "waiting" | "following"
local Debris = game:GetService("Debris")
local Players = game:GetService("Players")
local RunService = game:GetService("RunService")
local TweenService = game:GetService("TweenService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Config = require(ReplicatedStorage.Shared.Config)

local Events = {}

type Ctx = {
	state: Folder,
	add: (string, number) -> (),
	toast: (Player?, string) -> (),
	World: any,
	Creatures: any,
}
local ctx: Ctx
local folder: Folder
local bag: { string } = {}
local lastEvent = ""
local dayToken = 0 -- bumps every morning and evening, so old threads stop

---------------------------------------------------------------- helpers
local function part(props: { [string]: any }): Part
	local p = Instance.new("Part")
	p.Anchored = true
	p.CanCollide = false
	p.CanQuery = false
	p.TopSurface = Enum.SurfaceType.Smooth
	p.BottomSurface = Enum.SurfaceType.Smooth
	for k, v in props do
		(p :: any)[k] = v
	end
	if not props.Parent then
		p.Parent = folder
	end
	return p
end

local function prompt(parent: Instance, objectText: string, actionText: string, distance: number?): ProximityPrompt
	local pr = Instance.new("ProximityPrompt")
	pr.ObjectText = objectText
	pr.ActionText = actionText
	pr.HoldDuration = 0 -- one tap: holding was easy to miss on a phone
	pr.MaxActivationDistance = distance or 12
	pr.RequiresLineOfSight = false
	-- two things close together (a crate next to an egg) both show their button
	pr.Exclusivity = Enum.ProximityPromptExclusivity.AlwaysShow
	pr.Parent = parent
	return pr
end

local function aliveRoots(): { BasePart }
	local roots = {}
	for _, player in Players:GetPlayers() do
		local char = player.Character
		local hum = char and char:FindFirstChildOfClass("Humanoid")
		local root = char and char:FindFirstChild("HumanoidRootPart")
		if hum and root and hum.Health > 0 then
			table.insert(roots, root :: BasePart)
		end
	end
	return roots
end

local function warehouseSpot(margin: number): Vector3
	local wh = Config.WAREHOUSE
	return Vector3.new(
		wh.cx + (math.random() * 2 - 1) * (wh.sx / 2 - margin),
		0,
		wh.cz + (math.random() * 2 - 1) * (wh.sz / 2 - margin)
	)
end

local function set(name: string, value: any)
	ctx.state:SetAttribute(name, value)
end

---------------------------------------------------------------- supply drop
local supply: Part
local supplyPrompt: ProximityPrompt

local function setSupply(shown: boolean, at: Vector3?)
	local p = at or Vector3.new(8, 0, 30)
	supply.Position = Vector3.new(p.X, if shown then 2 else -20, p.Z)
	supply.CanCollide = shown
	supplyPrompt.Enabled = shown
	set("SupplyUp", shown)
end

---------------------------------------------------------------- oxygen leak
local leak: Part
local leakPrompt: ProximityPrompt

local function setLeak(on: boolean)
	set("Leak", on)
	leak.Position = Vector3.new(leak.Position.X, if on then 4 else -20, leak.Position.Z)
	leakPrompt.Enabled = on
end

---------------------------------------------------------------- meteors
local function meteorChunk(at: Vector3)
	local chunk = part({
		Name = "MeteorChunk",
		Shape = Enum.PartType.Ball,
		Size = Vector3.new(2.4, 2.4, 2.4),
		Position = Vector3.new(at.X, 1.2, at.Z),
		Color = Color3.fromRGB(255, 120, 40),
		Material = Enum.Material.Neon,
	})
	local light = Instance.new("PointLight")
	light.Color = chunk.Color
	light.Range = 10
	light.Parent = chunk
	local pr = prompt(chunk, "Meteor Chunk", "Collect", 10)
	set("Chunks", (ctx.state:GetAttribute("Chunks") or 0) + 1)
	pr.Triggered:Connect(function(player)
		if not chunk.Parent then
			return
		end
		chunk:Destroy()
		set("Chunks", math.max(0, (ctx.state:GetAttribute("Chunks") or 1) - 1))
		ctx.add("Scrap", Config.METEOR_CHUNK_SCRAP)
		ctx.toast(player, "+" .. Config.METEOR_CHUNK_SCRAP .. " Scrap (meteor chunk)")
	end)
end

local function meteor(at: Vector3, token: number)
	local radius = Config.METEOR_RADIUS
	local ring = part({
		Name = "MeteorWarning",
		Shape = Enum.PartType.Cylinder,
		Size = Vector3.new(0.2, radius * 2, radius * 2),
		CFrame = CFrame.new(at.X, 0.15, at.Z) * CFrame.Angles(0, 0, math.rad(90)),
		Color = Color3.fromRGB(255, 40, 30),
		Material = Enum.Material.Neon,
		Transparency = 0.45,
	})
	local rock = part({
		Name = "Meteor",
		Shape = Enum.PartType.Ball,
		Size = Vector3.new(4, 4, 4),
		Position = Vector3.new(at.X + 18, 70, at.Z),
		Color = Color3.fromRGB(255, 140, 40),
		Material = Enum.Material.Neon,
	})
	local fire = Instance.new("Fire")
	fire.Size = 8
	fire.Parent = rock
	TweenService:Create(
		rock,
		TweenInfo.new(Config.METEOR_WARNING, Enum.EasingStyle.Quad, Enum.EasingDirection.In),
		{ Position = Vector3.new(at.X, 2, at.Z) }
	):Play()
	task.wait(Config.METEOR_WARNING)
	ring:Destroy()
	rock:Destroy()
	local blast = part({
		Name = "MeteorBlast",
		Shape = Enum.PartType.Ball,
		Size = Vector3.new(2, 2, 2),
		Position = Vector3.new(at.X, 1, at.Z),
		Color = Color3.fromRGB(255, 170, 60),
		Material = Enum.Material.Neon,
		Transparency = 0.2,
	})
	TweenService:Create(blast, TweenInfo.new(0.4), { Size = Vector3.one * radius * 2.4, Transparency = 1 }):Play()
	Debris:AddItem(blast, 0.5)
	local sound = Instance.new("Sound")
	sound.SoundId = "rbxasset://sounds/collide.wav"
	sound.Volume = 1
	sound.RollOffMaxDistance = 120
	sound.Parent = blast
	sound:Play()
	for _, root in aliveRoots() do
		local flat = Vector3.new(root.Position.X - at.X, 0, root.Position.Z - at.Z)
		if flat.Magnitude <= radius then
			local hum = (root.Parent :: Model):FindFirstChildOfClass("Humanoid")
			if hum then
				hum:TakeDamage(Config.METEOR_DAMAGE)
			end
		end
	end
	-- no chunk once the day is over: it would lie there all night
	if dayToken == token then
		meteorChunk(at)
	end
end

local function meteorShower(token: number)
	set("MeteorsActive", true)
	task.wait(4)
	for _ = 1, Config.METEOR_COUNT do
		if dayToken ~= token then
			break
		end
		-- aim near a player so everyone has to dodge, wherever they are
		local roots = aliveRoots()
		local at: Vector3
		if #roots > 0 and math.random() < 0.75 then
			local r = roots[math.random(1, #roots)].Position
			local angle = math.random() * math.pi * 2
			local dist = math.random() * 10
			at = Vector3.new(r.X + math.cos(angle) * dist, 0, r.Z + math.sin(angle) * dist)
			if not ctx.Creatures.room(at) then
				at = Vector3.new(r.X, 0, r.Z)
			end
		else
			at = warehouseSpot(8)
		end
		task.spawn(meteor, at, token)
		task.wait(2.2 + math.random() * 1.6)
	end
	task.wait(Config.METEOR_WARNING)
	if dayToken == token then
		set("MeteorsActive", false)
	end
end

---------------------------------------------------------------- survivor
local survivor: Model? = nil
local follow: Player? = nil

local function removeSurvivor()
	if survivor then
		survivor:Destroy()
	end
	survivor = nil
	follow = nil
	set("Survivor", "")
end

-- A stranded crew member built from blocks (its own model, moved with PivotTo).
local function makeSurvivor(at: Vector3): Model
	local model = Instance.new("Model")
	model.Name = "Survivor"
	local root = part({
		Name = "Root",
		Size = Vector3.new(2, 5, 2),
		Position = Vector3.new(at.X, 2.5, at.Z),
		Transparency = 1,
		Parent = model,
	})
	local function block(name: string, size: Vector3, offset: Vector3, color: Color3, material: Enum.Material?)
		part({
			Name = name,
			Size = size,
			CFrame = root.CFrame * CFrame.new(offset),
			Color = color,
			Material = material or Enum.Material.SmoothPlastic,
			Parent = model,
		})
	end
	local suit = Color3.fromRGB(235, 235, 240)
	block("Legs", Vector3.new(1.8, 2, 1), Vector3.new(0, -1.5, 0), Color3.fromRGB(70, 74, 84))
	block("Torso", Vector3.new(2.2, 2, 1.2), Vector3.new(0, 0.5, 0), suit)
	block("Band", Vector3.new(2.3, 0.4, 1.3), Vector3.new(0, 0.2, 0), Color3.fromRGB(230, 120, 40))
	block("Helmet", Vector3.new(1.6, 1.5, 1.5), Vector3.new(0, 2.25, 0), suit)
	block(
		"Visor",
		Vector3.new(1.2, 0.7, 0.2),
		Vector3.new(0, 2.3, -0.75),
		Color3.fromRGB(80, 220, 255),
		Enum.Material.Neon
	)
	model.PrimaryPart = root
	local board = Instance.new("BillboardGui")
	board.Size = UDim2.fromScale(6, 1.4)
	board.StudsOffset = Vector3.new(0, 4, 0)
	board.AlwaysOnTop = true
	board.MaxDistance = 120
	board.Parent = root
	local label = Instance.new("TextLabel")
	label.Size = UDim2.fromScale(1, 1)
	label.BackgroundTransparency = 1
	label.TextScaled = true
	label.Font = Enum.Font.GothamBold
	label.TextColor3 = Color3.fromRGB(120, 230, 255)
	label.TextStrokeTransparency = 0.3
	label.Text = "HELP!"
	label.Parent = board
	model.Parent = folder
	return model
end

local function startSurvivor()
	removeSurvivor()
	local at = warehouseSpot(10)
	local model = makeSurvivor(at)
	survivor = model
	set("Survivor", "waiting")
	local pr = prompt(model.PrimaryPart :: BasePart, "Survivor", "Help", 12)
	pr.Triggered:Connect(function(player)
		if survivor ~= model or follow then
			return
		end
		follow = player
		pr.Enabled = false
		set("Survivor", "following")
		local label = (model.PrimaryPart :: BasePart):FindFirstChildOfClass("BillboardGui")
		if label then
			(label:FindFirstChildOfClass("TextLabel") :: TextLabel).Text = "FOLLOWING"
		end
		ctx.toast(nil, player.DisplayName .. " is leading the survivor home - get to the base!")
	end)
end

local function stepSurvivor(dt: number)
	local model = survivor
	if not (model and follow) then
		return
	end
	local char = follow.Character
	local hum = char and char:FindFirstChildOfClass("Humanoid")
	local root = char and char:FindFirstChild("HumanoidRootPart") :: BasePart?
	local pos = model:GetPivot().Position
	if not (hum and root and hum.Health > 0 and follow.Parent) then
		-- the leader fell: the survivor waits where it is
		follow = nil
		set("Survivor", "waiting")
		local pr = (model.PrimaryPart :: BasePart):FindFirstChildOfClass("ProximityPrompt")
		if pr then
			pr.Enabled = true
		end
		return
	end
	if ctx.World.inBase(pos) then
		removeSurvivor()
		ctx.add("Scrap", Config.SURVIVOR_REWARD)
		ctx.add("Food", 1)
		ctx.add("Canisters", 1)
		ctx.toast(nil, "The survivor is safe! +" .. Config.SURVIVOR_REWARD .. " Scrap  +1 Food  +1 O2 for the team")
		return
	end
	local target = Vector3.new(root.Position.X, pos.Y, root.Position.Z)
	-- route through the doors like the creatures do
	for _, x in Config.DOOR_PLANES do
		if (pos.X - x) * (target.X - x) < 0 then
			local dir = if target.X > pos.X then 1 else -1
			target = if math.abs(pos.Z) > 2.5
				then Vector3.new(x - dir * 5, pos.Y, 0)
				else Vector3.new(x + dir * 5, pos.Y, 0)
			break
		end
	end
	local delta = target - pos
	if delta.Magnitude > 4 then
		local newPos = pos + delta.Unit * math.min(15 * dt, delta.Magnitude - 4)
		model:PivotTo(CFrame.lookAt(newPos, newPos + delta.Unit))
	end
end

---------------------------------------------------------------- daily roll
local function draw(day: number, taken: { [string]: boolean }): string
	for _ = 1, 30 do
		if #bag == 0 then
			for _, id in Config.EVENTS do
				table.insert(bag, id)
			end
		end
		local i = math.random(1, #bag)
		local id = bag[i]
		-- day 1 starts gently: no leak and no robot
		local ok = not taken[id] and id ~= lastEvent and not (day == 1 and (id == "leak" or id == "robot"))
		if ok then
			table.remove(bag, i)
			return id
		end
	end
	return "supply"
end

-- Morning: picks and starts today's events. Returns how many eggs to spawn (nil = usual).
function Events.startDay(day: number): number?
	dayToken += 1
	local token = dayToken
	setSupply(false)
	setLeak(false)
	set("Chunks", 0)
	set("MeteorsActive", false)
	removeSurvivor()
	local count = if day >= Config.EVENT_DOUBLE_FROM then 2 else 1
	local taken = {}
	local picked = {}
	for _ = 1, count do
		local id = draw(day, taken)
		taken[id] = true
		table.insert(picked, id)
	end
	lastEvent = picked[1]
	set("Events", table.concat(picked, ","))
	local eggs: number? = nil
	for _, id in picked do
		if id == "supply" then
			setSupply(true, warehouseSpot(12))
			ctx.toast(nil, "EVENT: a supply drop landed in the Cargo Bay - open it!")
		elseif id == "leak" then
			setLeak(true)
			ctx.toast(nil, "EVENT: OXYGEN LEAK - seal the red vent on the base's south wall")
		elseif id == "eggs" then
			eggs = 4
			ctx.toast(nil, "EVENT: egg rush - four eggs in the Cargo Bay today")
		elseif id == "meteors" then
			task.spawn(meteorShower, token)
			ctx.toast(nil, "EVENT: METEOR SHOWER - dodge the red circles, collect the chunks")
		elseif id == "robot" then
			ctx.Creatures.spawnRobot(warehouseSpot(15))
			set("RobotAlive", true)
			ctx.toast(nil, "EVENT: a security robot went rogue in the Cargo Bay - destroy it!")
		elseif id == "survivor" then
			startSurvivor()
			ctx.toast(nil, "EVENT: a survivor is calling for help in the Cargo Bay - bring them to the base")
		end
	end
	return eggs
end

-- Evening: daytime events end (the leak stays until it is sealed).
function Events.endDay()
	dayToken += 1
	setSupply(false)
	set("MeteorsActive", false)
	set("Chunks", 0)
	for _, child in folder:GetChildren() do
		if child.Name == "MeteorChunk" then
			child:Destroy()
		end
	end
	if survivor then
		removeSurvivor()
		ctx.toast(nil, "The survivor was lost in the dark")
	end
	if ctx.state:GetAttribute("RobotAlive") then
		ctx.Creatures.removeKind("robot")
		set("RobotAlive", false)
	end
	set("Events", "")
end

-- New run.
function Events.reset()
	bag = {}
	lastEvent = ""
	Events.endDay()
	setLeak(false)
end

-- Called for every creature killed.
function Events.onKilled(kind: string, scrap: number)
	if kind == "robot" then
		set("RobotAlive", false)
		ctx.toast(nil, "The rogue robot is down! +" .. scrap .. " Scrap")
	elseif kind == "boss" then
		ctx.toast(nil, "BOSS DEFEATED! +" .. scrap .. " Scrap")
	end
end

function Events.init(context: Ctx)
	ctx = context
	folder = Instance.new("Folder")
	folder.Name = "Events"
	folder.Parent = workspace
	for name, value in
		{
			Events = "",
			Leak = false,
			SupplyUp = false,
			RobotAlive = false,
			MeteorsActive = false,
			Chunks = 0,
			Survivor = "",
		}
	do
		set(name, value)
	end

	-- Supply drop: a glowing case, gone at nightfall.
	supply = part({
		Name = "SupplyDrop",
		Size = Vector3.new(5, 4, 5),
		Position = Vector3.new(8, -20, 30),
		Color = Color3.fromRGB(255, 190, 60),
		Material = Enum.Material.Neon,
	})
	supplyPrompt = prompt(supply, "Supply Drop", "Open")
	supplyPrompt.Enabled = false
	supplyPrompt.Triggered:Connect(function(player)
		if not supplyPrompt.Enabled then
			return
		end
		setSupply(false)
		ctx.add("Scrap", Config.SUPPLY_SCRAP)
		ctx.add("Food", 1)
		ctx.toast(nil, player.DisplayName .. " opened the supply drop: +" .. Config.SUPPLY_SCRAP .. " Scrap  +1 Food")
	end)

	-- Oxygen leak: a red vent on the base's south wall; the base stops refilling
	-- oxygen (and slowly loses it) until someone seals it.
	leak = part({
		Name = "LeakVent",
		Size = Vector3.new(4, 4, 1),
		Position = Vector3.new(-30, -20, Config.BASE.cz + Config.BASE.sz / 2 - 1.6),
		Color = Color3.fromRGB(255, 60, 50),
		Material = Enum.Material.Neon,
	})
	leakPrompt = prompt(leak, "Oxygen Leak", "Seal")
	leakPrompt.Enabled = false
	leakPrompt.Triggered:Connect(function(player)
		if ctx.state:GetAttribute("Leak") then
			setLeak(false)
			ctx.toast(nil, player.DisplayName .. " sealed the oxygen leak")
		end
	end)

	RunService.Heartbeat:Connect(stepSurvivor)
end

return Events
