-- Night creatures: simple kinematic chasers that route through the doors.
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
	local p = Instance.new("Part")
	p.Name = "Creature"
	p.Shape = Enum.PartType.Ball
	p.Size = Vector3.new(4.5, 4.5, 4.5)
	p.Material = Enum.Material.Neon
	p.Color = Color3.fromRGB(190, 70, 255)
	p.Anchored = true
	p.CanCollide = false
	p.Position = Vector3.new(wh.cx + math.random(-10, 40), 2.6, wh.cz + math.random(-wh.sz / 2 + 6, wh.sz / 2 - 6))
	p:SetAttribute("Health", Config.CREATURE_HEALTH + dayNumber * 3)
	local light = Instance.new("PointLight")
	light.Color = p.Color
	light.Range = 14
	light.Parent = p
	local sparks = Instance.new("ParticleEmitter")
	sparks.Color = ColorSequence.new(Color3.fromRGB(220, 140, 255))
	sparks.LightEmission = 1
	sparks.Size = NumberSequence.new(0.9, 0)
	sparks.Lifetime = NumberRange.new(0.5, 0.9)
	sparks.Rate = 22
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
					creature.Position = pos + delta.Unit * math.min(speed * dt, delta.Magnitude)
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
				creature.Color = Color3.fromRGB(255, 255, 255)
				task.delay(0.1, function()
					if creature.Parent then
						creature.Color = Color3.fromRGB(190, 70, 255)
					end
				end)
			end
		end
	end
	return hits
end

return Creatures
