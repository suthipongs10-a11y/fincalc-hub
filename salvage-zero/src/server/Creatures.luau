-- Night creatures: simple kinematic chasers that route through the doors.
-- Each creature is a Model of anchored parts, moved with PivotTo.
local Debris = game:GetService("Debris")
local InsertService = game:GetService("InsertService")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local TweenService = game:GetService("TweenService")
local Config = require(ReplicatedStorage.Shared.Config)

local Creatures = {}

local folder: Folder
local active = false
local dayNumber = 1
local lastHit: { [Player]: number } = {}
local onKilled: ((scrap: number) -> ())?

-- Crawler model built by art/make_crawler.py and uploaded through Open Cloud.
local CRAWLER_ASSET_ID = 118875360532278
local CRAWLER_LENGTH = 8 -- studs, longest side
local PURPLE = Color3.fromRGB(190, 70, 255)
local KIND_GLOW = {
	runner = Color3.fromRGB(190, 255, 90),
	brute = Color3.fromRGB(255, 80, 60),
	boss = Color3.fromRGB(255, 190, 40),
}
-- Built-in Roblox sounds (no upload needed).
local SOUND_SWING = "rbxasset://sounds/swordslash.wav"
local SOUND_HIT = "rbxasset://sounds/swordlunge.wav"
local SOUND_DEATH = "rbxasset://sounds/splat.wav"

local template: Model? = nil
local templateY = 2.6

local function report(message: string)
	warn(message)
	local state = ReplicatedStorage:FindFirstChild("GameState")
	if state then
		state:SetAttribute("LastError", message)
	end
end

local function paint(mesh: MeshPart)
	local name = string.lower(mesh.Name)
	mesh.Material = Enum.Material.SmoothPlastic
	if string.find(name, "eye") then
		mesh.Color = Color3.fromRGB(130, 255, 130)
		mesh.Material = Enum.Material.Neon
	elseif string.find(name, "glow") then
		mesh.Color = Color3.fromRGB(235, 100, 255)
		mesh.Material = Enum.Material.Neon
	elseif string.find(name, "bone") then
		mesh.Color = Color3.fromRGB(232, 222, 200)
	elseif string.find(name, "leg") then
		mesh.Color = Color3.fromRGB(52, 28, 80)
	elseif mesh.TextureID == "" then
		-- body: only tinted when the skin texture did not come through the import
		mesh.Color = Color3.fromRGB(110, 48, 160)
	end
end

local function makeRoot(size: Vector3, visible: boolean): Part
	local root = Instance.new("Part")
	root.Name = "Root"
	root.Size = size
	root.Anchored = true
	root.CanCollide = false
	root.CanQuery = false
	root.Transparency = if visible then 0 else 1
	return root
end

local function loadTemplate()
	local ok, result = pcall(function()
		return InsertService:LoadAsset(CRAWLER_ASSET_ID)
	end)
	if not ok then
		report("Crawler model failed to load: " .. tostring(result))
		return
	end
	local model = Instance.new("Model")
	model.Name = "Creature"
	local count = 0
	for _, d in (result :: Instance):GetDescendants() do
		if d:IsA("MeshPart") then
			count += 1
			paint(d)
			d.Anchored = true
			d.CanCollide = false
			d.CanQuery = false
			d.Parent = model
		end
	end
	if count == 0 then
		report("Crawler model has no meshes")
		return
	end
	local _, size = model:GetBoundingBox()
	model:ScaleTo(CRAWLER_LENGTH / math.max(size.X, size.Y, size.Z))
	local boxCFrame, boxSize = model:GetBoundingBox()
	local root = makeRoot(Vector3.new(3, 2, 3), false)
	root.CFrame = CFrame.new(boxCFrame.Position)
	root.Parent = model
	model.PrimaryPart = root
	templateY = boxSize.Y / 2 + 0.15
	template = model

	-- Display specimen in the base, so the model can be reviewed in daylight.
	local stand = Instance.new("Part")
	stand.Name = "SpecimenStand"
	stand.Anchored = true
	stand.Size = Vector3.new(10, 1, 10)
	stand.Position = Vector3.new(22, 0.5, -24)
	stand.Color = Color3.fromRGB(38, 42, 52)
	stand.Material = Enum.Material.Metal
	stand.Parent = workspace
	local specimen = model:Clone()
	specimen.Name = "Specimen"
	local at = Vector3.new(22, 1 + templateY, -24)
	specimen:PivotTo(CFrame.lookAt(at, Vector3.new(8, at.Y, 16)))
	specimen.Parent = workspace
end

-- One-shot effect at a point: optional sound and optional floating text.
local function effect(pos: Vector3, soundId: string?, text: string?, color: Color3?)
	local anchor = Instance.new("Part")
	anchor.Name = "Fx"
	anchor.Anchored = true
	anchor.CanCollide = false
	anchor.CanQuery = false
	anchor.Transparency = 1
	anchor.Size = Vector3.new(1, 1, 1)
	anchor.Position = pos
	anchor.Parent = workspace
	if soundId then
		local sound = Instance.new("Sound")
		sound.SoundId = soundId
		sound.Volume = 0.7
		sound.RollOffMaxDistance = 90
		sound.Parent = anchor
		sound:Play()
	end
	if text then
		local board = Instance.new("BillboardGui")
		board.Size = UDim2.fromScale(5, 1.6)
		board.StudsOffset = Vector3.new(0, 2, 0)
		board.AlwaysOnTop = true
		board.Parent = anchor
		local label = Instance.new("TextLabel")
		label.Size = UDim2.fromScale(1, 1)
		label.BackgroundTransparency = 1
		label.TextScaled = true
		label.Font = Enum.Font.GothamBold
		label.TextColor3 = color or Color3.new(1, 1, 1)
		label.TextStrokeTransparency = 0.2
		label.Text = text
		label.Parent = board
		TweenService:Create(board, TweenInfo.new(0.7), { StudsOffset = Vector3.new(0, 5.5, 0) }):Play()
		TweenService:Create(label, TweenInfo.new(0.7), { TextTransparency = 1, TextStrokeTransparency = 1 }):Play()
	end
	Debris:AddItem(anchor, 1.5)
end

-- Expanding glow where a creature died.
local function burst(pos: Vector3, color: Color3, size: number)
	local ball = Instance.new("Part")
	ball.Name = "Burst"
	ball.Shape = Enum.PartType.Ball
	ball.Anchored = true
	ball.CanCollide = false
	ball.CanQuery = false
	ball.CastShadow = false
	ball.Material = Enum.Material.Neon
	ball.Color = color
	ball.Transparency = 0.2
	ball.Size = Vector3.new(2, 2, 2)
	ball.Position = pos
	ball.Parent = workspace
	TweenService:Create(ball, TweenInfo.new(0.35), { Size = Vector3.new(size, size, size), Transparency = 1 }):Play()
	Debris:AddItem(ball, 0.5)
end

-- True where a creature may stand (rooms and the corridor), so knockback never
-- pushes one through a wall.
local function walkable(p: Vector3): boolean
	local b, w = Config.BASE, Config.WAREHOUSE
	local function inside(r): boolean
		return math.abs(p.X - r.cx) < r.sx / 2 - 3 and math.abs(p.Z - r.cz) < r.sz / 2 - 3
	end
	return inside(b) or inside(w) or (math.abs(p.Z) < 4 and p.X > b.cx and p.X < w.cx)
end

local function rollKind(): string
	local kinds = Config.CREATURE_KINDS
	local r = math.random()
	if dayNumber >= kinds.brute.from and r < 0.15 then
		return "brute"
	elseif dayNumber >= kinds.runner.from and r < 0.45 then
		return "runner"
	end
	return "crawler"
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

-- Where to walk next so that walls are crossed only at the doors (Z = 0).
local function nextPoint(pos: Vector3, target: Vector3): Vector3
	local plane: number? = nil
	for _, x in Config.DOOR_PLANES do
		if (pos.X - x) * (target.X - x) < 0 then
			if plane == nil or math.abs(pos.X - x) < math.abs(pos.X - plane) then
				plane = x
			end
		end
	end
	if plane == nil then
		return target
	end
	local dir = if target.X > pos.X then 1 else -1
	if math.abs(pos.Z) > 2.5 then
		return Vector3.new(plane - dir * 5, pos.Y, 0)
	end
	return Vector3.new(plane + dir * 5, pos.Y, 0)
end

local function bossState(health: number, max: number)
	local state = ReplicatedStorage:FindFirstChild("GameState")
	if state then
		state:SetAttribute("BossHealth", math.max(0, math.floor(health)))
		state:SetAttribute("BossMax", math.floor(max))
	end
end

local function spawnOne(forced: string?)
	local wh = Config.WAREHOUSE
	local kindName = forced or rollKind()
	local kind = Config.CREATURE_KINDS[kindName]
	local glow = KIND_GLOW[kindName] or PURPLE
	local model: Model
	local y = 2.6
	if template then
		model = template:Clone()
		y = templateY * kind.scale
		if kind.scale ~= 1 then
			model:ScaleTo(template:GetScale() * kind.scale)
		end
		if KIND_GLOW[kindName] then
			for _, d in model:GetDescendants() do
				if d:IsA("MeshPart") then
					local name = string.lower(d.Name)
					if string.find(name, "glow") or string.find(name, "eye") then
						d.Color = glow
					elseif kindName == "boss" and not string.find(name, "bone") then
						-- gold body and legs (drops the purple skin texture)
						d.TextureID = ""
						d.Color = if string.find(name, "leg")
							then Color3.fromRGB(120, 82, 22)
							else Color3.fromRGB(190, 136, 34)
					end
				end
			end
		end
	else
		-- fallback when the model could not be loaded: a glowing ball
		model = Instance.new("Model")
		model.Name = "Creature"
		local ball = makeRoot(Vector3.new(4.5, 4.5, 4.5), true)
		ball.Shape = Enum.PartType.Ball
		ball.Material = Enum.Material.Neon
		ball.Color = PURPLE
		ball.Parent = model
		model.PrimaryPart = ball
	end
	local root = model.PrimaryPart :: BasePart
	model:PivotTo(CFrame.new(wh.cx + math.random(-10, 40), y, wh.cz + math.random(-wh.sz / 2 + 6, wh.sz / 2 - 6)))
	model:SetAttribute("Health", (Config.CREATURE_HEALTH + dayNumber * 3) * kind.health)
	model:SetAttribute("Speed", kind.speed)
	model:SetAttribute("Damage", kind.damage)
	model:SetAttribute("Scrap", kind.scrap)
	model:SetAttribute("Reach", kind.reach or math.max(1, kind.scale))
	if kindName == "boss" then
		local health = model:GetAttribute("Health") :: number
		model:SetAttribute("Boss", true)
		model:SetAttribute("MaxHealth", health)
		bossState(health, health)
	end
	model:SetAttribute("StunUntil", 0)
	model:SetAttribute("Angle", math.random() * math.pi * 2)

	local flash = Instance.new("Highlight")
	flash.Name = "Flash"
	flash.FillColor = Color3.new(1, 1, 1)
	flash.FillTransparency = 1
	flash.OutlineColor = glow
	flash.OutlineTransparency = 0.35
	flash.DepthMode = Enum.HighlightDepthMode.Occluded
	flash.Parent = model

	local light = Instance.new("PointLight")
	light.Color = glow
	light.Range = 12
	light.Brightness = 0.8
	light.Parent = root
	model.Parent = folder
end

local function maxCount(): number
	return math.min(3 + math.floor(dayNumber / 2), 12)
end

function Creatures.init(killedCallback: (scrap: number) -> ())
	onKilled = killedCallback
	folder = Instance.new("Folder")
	folder.Name = "Creatures"
	folder.Parent = workspace
	task.spawn(loadTemplate)

	RunService.Heartbeat:Connect(function(dt)
		if not active then
			return
		end
		local roots = aliveRoots()
		if #roots == 0 then
			return
		end
		local baseSpeed = 11 + dayNumber * 0.3
		local now = os.clock()
		for _, c in folder:GetChildren() do
			local creature = c :: Model
			local pos = creature:GetPivot().Position
			local best: BasePart? = nil
			local bestDist = math.huge
			for _, root in roots do
				local d = (root.Position - pos).Magnitude
				if d < bestDist then
					best, bestDist = root, d
				end
			end
			if best then
				local target = Vector3.new(best.Position.X, pos.Y, best.Position.Z)
				-- Once nothing is in the way, stand a little off the player, each creature on
				-- its own side, so they surround instead of piling onto one spot.
				local goal = nextPoint(pos, target)
				if goal == target then
					local angle = creature:GetAttribute("Angle") or 0
					local stand = 3.2 * (creature:GetAttribute("Reach") or 1)
					goal = target + Vector3.new(math.cos(angle), 0, math.sin(angle)) * stand
				end
				local delta = goal - pos
				local speed = baseSpeed * (creature:GetAttribute("Speed") or 1)
				if delta.Magnitude > 0.5 and now >= (creature:GetAttribute("StunUntil") or 0) then
					local newPos = pos + delta.Unit * math.min(speed * dt, delta.Magnitude)
					creature:PivotTo(CFrame.lookAt(newPos, newPos + delta.Unit))
				end
				if bestDist <= Config.CREATURE_HIT_RANGE * (creature:GetAttribute("Reach") or 1) then
					local player = Players:GetPlayerFromCharacter(best.Parent)
					if player and now - (lastHit[player] or 0) >= 1 then
						lastHit[player] = now
						local hum = (best.Parent :: Model):FindFirstChildOfClass("Humanoid")
						if hum then
							hum:TakeDamage(Config.CREATURE_DAMAGE * (creature:GetAttribute("Damage") or 1))
						end
					end
				end
			end
		end
	end)

	task.spawn(function()
		while true do
			task.wait(6)
			if active and #folder:GetChildren() < maxCount() then
				spawnOne()
			end
		end
	end)
end

function Creatures.start(day: number)
	dayNumber = day
	active = true
	for _ = 1, math.min(2 + math.floor(day / 3), 6) do
		spawnOne()
	end
	if day % Config.BOSS_EVERY == 0 then
		spawnOne("boss")
	end
end

function Creatures.clear()
	active = false
	folder:ClearAllChildren()
	bossState(0, 0)
end

-- Damages every creature near the position. Returns how many were hit.
function Creatures.hitNear(pos: Vector3, damage: number?): number
	local dealt = damage or Config.ATTACK_DAMAGE
	local hits = 0
	effect(pos, SOUND_SWING)
	for _, c in folder:GetChildren() do
		local creature = c :: Model
		local at = creature:GetPivot().Position
		local reach = creature:GetAttribute("Reach") or 1
		if (at - pos).Magnitude <= Config.ATTACK_RANGE + (reach - 1) * 3 then
			hits += 1
			local health = (creature:GetAttribute("Health") :: number) - dealt
			local flash = creature:FindFirstChild("Flash") :: Highlight?
			local color = if flash then flash.OutlineColor else PURPLE
			if health <= 0 then
				effect(at, SOUND_DEATH, "-" .. math.floor(dealt), Color3.fromRGB(255, 220, 90))
				burst(at, color, 6 + reach * 4)
				local scrap = Config.CREATURE_SCRAP * (creature:GetAttribute("Scrap") or 1)
				if creature:GetAttribute("Boss") then
					bossState(0, 0)
				end
				creature:Destroy()
				if onKilled then
					onKilled(scrap)
				end
			else
				effect(at, SOUND_HIT, "-" .. math.floor(dealt))
				creature:SetAttribute("Health", health)
				if creature:GetAttribute("Boss") then
					bossState(health, creature:GetAttribute("MaxHealth") :: number)
				end
				creature:SetAttribute("StunUntil", os.clock() + (if creature:GetAttribute("Boss") then 0.1 else 0.35))
				-- knock it back, away from the attacker
				local away = Vector3.new(at.X - pos.X, 0, at.Z - pos.Z)
				if away.Magnitude > 0.1 then
					local pushed = at + away.Unit * (4 / reach)
					if walkable(pushed) then
						creature:PivotTo(CFrame.lookAt(pushed, pushed - away.Unit))
					end
				end
				if flash then
					flash.FillTransparency = 0.15
					task.delay(0.12, function()
						if flash.Parent then
							flash.FillTransparency = 1
						end
					end)
				end
			end
		end
	end
	return hits
end

return Creatures
