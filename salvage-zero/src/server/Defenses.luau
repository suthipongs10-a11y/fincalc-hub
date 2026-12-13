-- Things the team buys with scrap to fight for it: turrets on fixed sockets and a
-- blaster (a ranged shot for the HIT button). All of it lasts one run.
local Debris = game:GetService("Debris")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Config = require(ReplicatedStorage.Shared.Config)

local Defenses = {}

type Ctx = {
	state: Folder,
	add: (string, number) -> (),
	toast: (Player?, string) -> (),
	World: any,
	Creatures: any,
}
type Turret = { at: Vector3, level: number, prompt: ProximityPrompt, model: Model?, nextShot: number }

local ctx: Ctx
local folder: Folder
local turrets: { Turret } = {}
local rackPrompt: ProximityPrompt

local ORANGE = Color3.fromRGB(230, 120, 40)
local DARK = Color3.fromRGB(40, 44, 54)
local CYAN = Color3.fromRGB(90, 220, 255)

local function part(props: { [string]: any }): Part
	if not props.Parent then
		props.Parent = folder
	end
	return ctx.World.part(props)
end

local function prompt(parent: Instance, objectText: string, actionText: string): ProximityPrompt
	local pr = Instance.new("ProximityPrompt")
	pr.ObjectText = objectText
	pr.ActionText = actionText
	pr.HoldDuration = 0 -- one tap: holding was easy to miss on a phone
	pr.MaxActivationDistance = 11
	pr.RequiresLineOfSight = false
	pr.Exclusivity = Enum.ProximityPromptExclusivity.AlwaysShow
	pr.Parent = parent
	return pr
end

-- A thin beam for one shot.
local function zap(from: Vector3, to: Vector3, color: Color3)
	local length = (to - from).Magnitude
	if length < 0.1 then
		return
	end
	local beam = Instance.new("Part")
	beam.Name = "Zap"
	beam.Anchored = true
	beam.CanCollide = false
	beam.CanQuery = false
	beam.CastShadow = false
	beam.Material = Enum.Material.Neon
	beam.Color = color
	beam.Size = Vector3.new(0.4, 0.4, length)
	beam.CFrame = CFrame.lookAt(from, to) * CFrame.new(0, 0, -length / 2)
	beam.Parent = workspace
	Debris:AddItem(beam, 0.15)
end

---------------------------------------------------------------- turrets
local function turretText(t: Turret)
	local cost = Config.TURRET_COST[t.level + 1]
	if not cost then
		t.prompt.Enabled = false
	else
		t.prompt.Enabled = true
		t.prompt.ObjectText = if t.level == 0 then "Turret Socket" else "Turret Lv " .. t.level
		t.prompt.ActionText = (if t.level == 0 then "Build turret" else "Upgrade") .. " (" .. cost .. " scrap)"
	end
end

-- The gun is its own model (it turns toward its target).
local function buildGun(t: Turret)
	if t.model then
		t.model:Destroy()
	end
	local model = Instance.new("Model")
	model.Name = "TurretGun"
	local y = 3.6
	local head = part({
		Name = "Head",
		Parent = model,
		Size = Vector3.new(2.6, 1.8, 3),
		Position = Vector3.new(t.at.X, y, t.at.Z),
		Color = ORANGE,
		CanCollide = false,
		CanQuery = false,
	})
	for i = 1, t.level do
		-- one barrel per level
		local x = (i - (t.level + 1) / 2) * 0.8
		part({
			Name = "Barrel",
			Parent = model,
			Size = Vector3.new(0.5, 0.5, 2.6),
			Position = Vector3.new(t.at.X + x, y, t.at.Z - 2.6),
			Color = DARK,
			CanCollide = false,
			CanQuery = false,
		})
	end
	part({
		Name = "Eye",
		Parent = model,
		Size = Vector3.new(1.6, 0.5, 0.3),
		Position = Vector3.new(t.at.X, y + 0.4, t.at.Z - 1.55),
		Color = CYAN,
		Material = Enum.Material.Neon,
		CanCollide = false,
		CanQuery = false,
	})
	model.PrimaryPart = head
	model.Parent = folder
	t.model = model
end

local function makeSocket(at: Vector3)
	local pad = part({
		Name = "TurretSocket",
		Size = Vector3.new(4.4, 0.4, 4.4),
		Position = Vector3.new(at.X, 0.2, at.Z),
		Color = DARK,
	})
	part({
		Name = "TurretRing",
		Size = Vector3.new(3.4, 0.1, 3.4),
		Position = Vector3.new(at.X, 0.45, at.Z),
		Color = Color3.fromRGB(255, 200, 40),
		Material = Enum.Material.Neon,
		CanCollide = false,
	})
	part({
		Name = "TurretPost",
		Size = Vector3.new(1.2, 2.4, 1.2),
		Position = Vector3.new(at.X, 1.6, at.Z),
		Color = DARK,
	})
	local t: Turret = {
		at = at,
		level = 0,
		prompt = prompt(pad, "Turret Socket", "Build turret"),
		model = nil,
		nextShot = 0,
	}
	turretText(t)
	t.prompt.Triggered:Connect(function(player)
		local cost = Config.TURRET_COST[t.level + 1]
		if not cost then
			return
		end
		if (ctx.state:GetAttribute("Scrap") :: number) < cost then
			ctx.toast(player, "Need " .. cost .. " scrap")
			return
		end
		ctx.add("Scrap", -cost)
		t.level += 1
		buildGun(t)
		turretText(t)
		ctx.toast(
			nil,
			player.DisplayName
				.. (if t.level == 1 then " built a turret" else " upgraded a turret to level " .. t.level)
		)
	end)
	table.insert(turrets, t)
end

local function turretLoop()
	while true do
		task.wait(0.25)
		local now = os.clock()
		for _, t in turrets do
			local model = t.model
			if t.level > 0 and model and now >= t.nextShot then
				local from = Vector3.new(t.at.X, 3.6, t.at.Z)
				local target = ctx.Creatures.nearest(from, Config.TURRET_RANGE)
				-- no shooting through a wall: the target must be in the turret's room
				if target and ctx.Creatures.roomAt(target:GetPivot().Position) ~= ctx.Creatures.roomAt(from) then
					target = nil
				end
				if target then
					t.nextShot = now + Config.TURRET_EVERY
					local to = target:GetPivot().Position
					local flat = Vector3.new(to.X, from.Y, to.Z)
					if (flat - from).Magnitude > 0.5 then
						model:PivotTo(CFrame.lookAt(from, flat))
					end
					zap(from, to, ORANGE)
					ctx.Creatures.damage(target, Config.TURRET_DAMAGE[t.level] or 10, from, false)
				end
			end
		end
	end
end

---------------------------------------------------------------- blaster
-- Called when a HIT reached nothing in melee range. Returns true if it fired.
function Defenses.shoot(from: Vector3, bonus: number): boolean
	if not ctx.state:GetAttribute("Blaster") then
		return false
	end
	local target = ctx.Creatures.nearest(from, Config.BLASTER_RANGE)
	if not target then
		return false
	end
	zap(from + Vector3.new(0, 1, 0), target:GetPivot().Position, CYAN)
	ctx.Creatures.damage(target, Config.BLASTER_DAMAGE + bonus, from, false)
	return true
end

-- New run: sockets empty again, the blaster is back on the rack.
function Defenses.reset()
	for _, t in turrets do
		if t.model then
			t.model:Destroy()
			t.model = nil
		end
		t.level = 0
		turretText(t)
	end
	ctx.state:SetAttribute("Blaster", false)
	rackPrompt.Enabled = true
end

function Defenses.init(context: Ctx)
	ctx = context
	folder = Instance.new("Folder")
	folder.Name = "Defenses"
	folder.Parent = workspace
	ctx.state:SetAttribute("Blaster", false)

	for _, at in Config.TURRET_SOCKETS do
		makeSocket(Vector3.new(at[1], 0, at[2]))
	end

	-- Weapon rack in the base, next to the trader stall.
	local r = Config.BLASTER_RACK
	local rack = part({
		Name = "WeaponRack",
		Size = Vector3.new(5, 6, 1.2),
		Position = Vector3.new(r[1], 3, r[2]),
		Color = DARK,
	})
	part({
		Name = "RackGun",
		Size = Vector3.new(3.4, 0.8, 0.5),
		Position = Vector3.new(r[1], 4, r[2] - 0.8),
		Color = CYAN,
		Material = Enum.Material.Neon,
		CanCollide = false,
	})
	part({
		Name = "RackGrip",
		Size = Vector3.new(0.7, 1.4, 0.5),
		Position = Vector3.new(r[1] + 1, 3.1, r[2] - 0.8),
		Color = ORANGE,
		CanCollide = false,
	})
	local board = Instance.new("BillboardGui")
	board.Size = UDim2.fromOffset(130, 36)
	board.StudsOffset = Vector3.new(0, 5, 0)
	board.AlwaysOnTop = true
	board.MaxDistance = 90
	board.Parent = rack
	local text = Instance.new("TextLabel")
	text.Size = UDim2.fromScale(1, 1)
	text.BackgroundColor3 = Color3.fromRGB(20, 90, 120)
	text.BackgroundTransparency = 0.25
	text.TextColor3 = Color3.new(1, 1, 1)
	text.Font = Enum.Font.GothamBold
	text.TextScaled = true
	text.Text = "BLASTER"
	text.Parent = board
	rackPrompt = prompt(rack, "Weapon Rack", "Blaster: HIT shoots far aliens (" .. Config.BLASTER_COST .. " scrap)")
	rackPrompt.Triggered:Connect(function(player)
		if ctx.state:GetAttribute("Blaster") then
			return
		end
		if (ctx.state:GetAttribute("Scrap") :: number) < Config.BLASTER_COST then
			ctx.toast(player, "Need " .. Config.BLASTER_COST .. " scrap")
			return
		end
		ctx.add("Scrap", -Config.BLASTER_COST)
		ctx.state:SetAttribute("Blaster", true)
		rackPrompt.Enabled = false
		ctx.toast(nil, player.DisplayName .. " bought the BLASTER: HIT now shoots aliens that are out of reach")
	end)

	task.spawn(turretLoop)
end

return Defenses
