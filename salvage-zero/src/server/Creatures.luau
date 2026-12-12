-- Night creatures: simple kinematic chasers that route through the doors.
-- Each creature is a Model of anchored parts, moved with PivotTo.
local InsertService = game:GetService("InsertService")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local Config = require(ReplicatedStorage.Shared.Config)

local Creatures = {}

local folder: Folder
local active = false
local dayNumber = 1
local lastHit: { [Player]: number } = {}
local onKilled: (() -> ())?

-- Crawler model built by art/make_crawler.py and uploaded through Open Cloud.
local CRAWLER_ASSET_ID = 118875360532278
local CRAWLER_LENGTH = 8 -- studs, longest side
local PURPLE = Color3.fromRGB(190, 70, 255)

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

local function spawnOne()
	local wh = Config.WAREHOUSE
	local model: Model
	local y = 2.6
	if template then
		model = template:Clone()
		y = templateY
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
	model:SetAttribute("Health", Config.CREATURE_HEALTH + dayNumber * 3)

	local flash = Instance.new("Highlight")
	flash.Name = "Flash"
	flash.FillColor = Color3.new(1, 1, 1)
	flash.FillTransparency = 1
	flash.OutlineColor = PURPLE
	flash.OutlineTransparency = 0.35
	flash.DepthMode = Enum.HighlightDepthMode.Occluded
	flash.Parent = model

	local light = Instance.new("PointLight")
	light.Color = PURPLE
	light.Range = 12
	light.Brightness = 0.8
	light.Parent = root
	model.Parent = folder
end

local function maxCount(): number
	return math.min(3 + math.floor(dayNumber / 2), 12)
end

function Creatures.init(killedCallback: () -> ())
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
		local speed = 11 + dayNumber * 0.3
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
				local delta = nextPoint(pos, target) - pos
				if delta.Magnitude > 0.5 then
					local newPos = pos + delta.Unit * math.min(speed * dt, delta.Magnitude)
					creature:PivotTo(CFrame.lookAt(newPos, newPos + delta.Unit))
				end
				if bestDist <= Config.CREATURE_HIT_RANGE then
					local player = Players:GetPlayerFromCharacter(best.Parent)
					if player and now - (lastHit[player] or 0) >= 1 then
						lastHit[player] = now
						local hum = (best.Parent :: Model):FindFirstChildOfClass("Humanoid")
						if hum then
							hum:TakeDamage(Config.CREATURE_DAMAGE)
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
end

function Creatures.clear()
	active = false
	folder:ClearAllChildren()
end

-- Damages every creature near the position. Returns how many were hit.
function Creatures.hitNear(pos: Vector3, damage: number?): number
	local hits = 0
	for _, c in folder:GetChildren() do
		local creature = c :: Model
		if (creature:GetPivot().Position - pos).Magnitude <= Config.ATTACK_RANGE then
			hits += 1
			local health = (creature:GetAttribute("Health") :: number) - (damage or Config.ATTACK_DAMAGE)
			if health <= 0 then
				creature:Destroy()
				if onKilled then
					onKilled()
				end
			else
				creature:SetAttribute("Health", health)
				local flash = creature:FindFirstChild("Flash") :: Highlight?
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
