-- Night creatures: simple kinematic chasers that route through the doors.
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local InsertService = game:GetService("InsertService")
local RunService = game:GetService("RunService")
local Config = require(ReplicatedStorage.Shared.Config)

local Creatures = {}

local folder: Folder
local active = false
local dayNumber = 1
local lastHit: { [Player]: number } = {}
local onKilled: (() -> ())?

-- Crawler model built by art/make_crawler.py and uploaded through Open Cloud.
local CRAWLER_ASSET_ID = 100719675920821
local CRAWLER_LENGTH = 7 -- studs, longest side
local PURPLE = Color3.fromRGB(190, 70, 255)

local template: Part? = nil -- invisible root with the mesh parts welded to it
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
	elseif string.find(name, "spike") then
		mesh.Color = Color3.fromRGB(235, 100, 255)
		mesh.Material = Enum.Material.Neon
	elseif string.find(name, "leg") then
		mesh.Color = Color3.fromRGB(58, 30, 88)
	else
		mesh.Color = Color3.fromRGB(124, 54, 176)
	end
end

local function loadTemplate()
	local ok, result = pcall(function()
		return InsertService:LoadAsset(CRAWLER_ASSET_ID)
	end)
	if not ok then
		report("Crawler model failed to load: " .. tostring(result))
		return
	end
	local holder = Instance.new("Model")
	local meshes: { MeshPart } = {}
	for _, d in (result :: Instance):GetDescendants() do
		if d:IsA("MeshPart") then
			table.insert(meshes, d)
		end
	end
	if #meshes == 0 then
		report("Crawler model has no meshes")
		return
	end
	for _, mesh in meshes do
		mesh.Anchored = true
		mesh.Parent = holder
	end
	local _, size = holder:GetBoundingBox()
	holder:ScaleTo(CRAWLER_LENGTH / math.max(size.X, size.Y, size.Z))
	local boxCFrame, boxSize = holder:GetBoundingBox()

	local root = Instance.new("Part")
	root.Name = "Creature"
	root.Size = Vector3.new(4, 3, 4)
	root.Transparency = 1
	root.Anchored = true
	root.CanCollide = false
	root.CFrame = CFrame.new(boxCFrame.Position)
	for _, mesh in meshes do
		paint(mesh)
		mesh.Anchored = false
		mesh.CanCollide = false
		mesh.CanQuery = false
		mesh.Massless = true
		local weld = Instance.new("WeldConstraint")
		weld.Part0 = root
		weld.Part1 = mesh
		weld.Parent = mesh
		mesh.Parent = root
	end
	holder:Destroy()
	templateY = boxSize.Y / 2 + 0.15
	template = root

	-- Display specimen in the base, so the model can be reviewed in daylight.
	local stand = Instance.new("Part")
	stand.Name = "SpecimenStand"
	stand.Anchored = true
	stand.Size = Vector3.new(9, 1, 9)
	stand.Position = Vector3.new(22, 0.5, -24)
	stand.Color = Color3.fromRGB(38, 42, 52)
	stand.Material = Enum.Material.Metal
	stand.Parent = workspace
	local specimen = root:Clone()
	specimen.Name = "Specimen"
	specimen.CFrame = CFrame.lookAt(Vector3.new(22, 1 + templateY, -24), Vector3.new(8, 1 + templateY, 16))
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
	local p: Part
	local y = 2.6
	if template then
		p = template:Clone()
		y = templateY
	else
		-- fallback when the model could not be loaded
		p = Instance.new("Part")
		p.Name = "Creature"
		p.Shape = Enum.PartType.Ball
		p.Size = Vector3.new(4.5, 4.5, 4.5)
		p.Material = Enum.Material.Neon
		p.Color = PURPLE
		p.Anchored = true
		p.CanCollide = false
	end
	p.CFrame = CFrame.new(wh.cx + math.random(-10, 40), y, wh.cz + math.random(-wh.sz / 2 + 6, wh.sz / 2 - 6))
	p:SetAttribute("Health", Config.CREATURE_HEALTH + dayNumber * 3)
	local flash = Instance.new("Highlight")
	flash.Name = "Flash"
	flash.FillColor = Color3.new(1, 1, 1)
	flash.FillTransparency = 1
	flash.OutlineColor = PURPLE
	flash.OutlineTransparency = 0.35
	flash.DepthMode = Enum.HighlightDepthMode.Occluded
	flash.Parent = p
	local light = Instance.new("PointLight")
	light.Color = PURPLE
	light.Range = 14
	light.Parent = p
	local sparks = Instance.new("ParticleEmitter")
	sparks.Color = ColorSequence.new(Color3.fromRGB(220, 140, 255))
	sparks.LightEmission = 1
	sparks.Size = NumberSequence.new(0.9, 0)
	sparks.Lifetime = NumberRange.new(0.5, 0.9)
	sparks.Rate = 10
	sparks.Speed = NumberRange.new(2, 5)
	sparks.SpreadAngle = Vector2.new(180, 180)
	sparks.Parent = p
	p.Parent = folder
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
			local creature = c :: Part
			local pos = creature.Position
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
				local goal = nextPoint(pos, target)
				local delta = goal - pos
				if delta.Magnitude > 0.5 then
					-- CFrame (not Position) so the welded mesh parts follow, and it faces its heading.
					local newPos = pos + delta.Unit * math.min(speed * dt, delta.Magnitude)
					creature.CFrame = CFrame.lookAt(newPos, newPos + delta.Unit)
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
function Creatures.hitNear(pos: Vector3): number
	local hits = 0
	for _, c in folder:GetChildren() do
		local creature = c :: Part
		if (creature.Position - pos).Magnitude <= Config.ATTACK_RANGE then
			hits += 1
			local health = (creature:GetAttribute("Health") :: number) - Config.ATTACK_DAMAGE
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
