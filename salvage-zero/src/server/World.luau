-- Builds the station from code: base (zone 1), corridor, warehouse (zone 2).
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Config = require(ReplicatedStorage.Shared.Config)

local World = {}

local WALL_H = 14
local WALL_T = 2

local folder: Folder

local function part(props: { [string]: any }): Part
	local p = Instance.new("Part")
	p.Anchored = true
	p.TopSurface = Enum.SurfaceType.Smooth
	p.BottomSurface = Enum.SurfaceType.Smooth
	p.Material = Enum.Material.Metal
	local parent = props.Parent or folder
	props.Parent = nil
	for k, v in props do
		(p :: any)[k] = v
	end
	p.Parent = parent
	return p
end
World.part = part

-- A wall running along X (north/south walls).
local function wallX(x: number, z: number, len: number, color: Color3)
	part({
		Name = "Wall",
		Size = Vector3.new(len, WALL_H, WALL_T),
		Position = Vector3.new(x, WALL_H / 2, z),
		Color = color,
	})
end

-- A wall running along Z (east/west walls), optionally with a door gap centered on cz.
local function wallZ(x: number, cz: number, len: number, color: Color3, door: boolean)
	if not door then
		part({
			Name = "Wall",
			Size = Vector3.new(WALL_T, WALL_H, len),
			Position = Vector3.new(x, WALL_H / 2, cz),
			Color = color,
		})
		return
	end
	local seg = (len - Config.DOOR_WIDTH) / 2
	local offset = Config.DOOR_WIDTH / 2 + seg / 2
	for _, sign in { -1, 1 } do
		part({
			Name = "Wall",
			Size = Vector3.new(WALL_T, WALL_H, seg),
			Position = Vector3.new(x, WALL_H / 2, cz + sign * offset),
			Color = color,
		})
	end
	-- door frame light
	part({
		Name = "DoorLight",
		Size = Vector3.new(WALL_T + 0.4, 1, Config.DOOR_WIDTH),
		Position = Vector3.new(x, WALL_H - 0.5, cz),
		Color = Color3.fromRGB(90, 220, 255),
		Material = Enum.Material.Neon,
		CanCollide = false,
	})
end

local function room(r, floorColor: Color3, wallColor: Color3, doorWest: boolean, doorEast: boolean)
	part({
		Name = "Floor",
		Size = Vector3.new(r.sx, 1, r.sz),
		Position = Vector3.new(r.cx, -0.5, r.cz),
		Color = floorColor,
		Material = Enum.Material.DiamondPlate,
	})
	wallX(r.cx, r.cz - r.sz / 2, r.sx, wallColor)
	wallX(r.cx, r.cz + r.sz / 2, r.sx, wallColor)
	wallZ(r.cx - r.sx / 2, r.cz, r.sz, wallColor, doorWest)
	wallZ(r.cx + r.sx / 2, r.cz, r.sz, wallColor, doorEast)
end

local function sign(text: string, position: Vector3, face: Enum.NormalId, color: Color3)
	local p = part({
		Name = "Sign",
		Size = Vector3.new(0.5, 5, 18),
		Position = position,
		Color = Color3.fromRGB(20, 22, 28),
		CanCollide = false,
	})
	local gui = Instance.new("SurfaceGui")
	gui.Face = face
	gui.Parent = p
	local label = Instance.new("TextLabel")
	label.Size = UDim2.fromScale(1, 1)
	label.BackgroundTransparency = 1
	label.TextScaled = true
	label.Font = Enum.Font.GothamBold
	label.TextColor3 = color
	label.Text = text
	label.Parent = gui
end

local function buildShip(): Part
	local model = Instance.new("Model")
	model.Name = "Ship"
	model.Parent = folder
	local white = Color3.fromRGB(225, 228, 235)
	local body = part({
		Name = "Body",
		Parent = model,
		Size = Vector3.new(12, 9, 24),
		Position = Vector3.new(-18, 7.5, -14),
		Color = white,
	})
	part({
		Name = "Nose",
		Parent = model,
		Size = Vector3.new(9, 6, 8),
		Position = Vector3.new(-18, 7.5, -30),
		Color = Color3.fromRGB(255, 120, 40),
	})
	part({
		Name = "Window",
		Parent = model,
		Size = Vector3.new(12.4, 3, 6),
		Position = Vector3.new(-18, 9.5, -20),
		Color = Color3.fromRGB(90, 220, 255),
		Material = Enum.Material.Neon,
		CanCollide = false,
	})
	for _, dx in { -5, 5 } do
		part({
			Name = "Engine",
			Parent = model,
			Size = Vector3.new(4, 4, 6),
			Position = Vector3.new(-18 + dx, 6, 0),
			Color = Color3.fromRGB(70, 75, 85),
		})
		for _, dz in { -22, -6 } do
			part({
				Name = "Leg",
				Parent = model,
				Size = Vector3.new(1.5, 3, 1.5),
				Position = Vector3.new(-18 + dx, 1.5, dz),
				Color = Color3.fromRGB(70, 75, 85),
			})
		end
	end

	local board = Instance.new("BillboardGui")
	board.Name = "Status"
	board.Size = UDim2.fromOffset(220, 60)
	board.StudsOffset = Vector3.new(0, 9, 0)
	board.AlwaysOnTop = true
	board.MaxDistance = 120
	board.Parent = body
	local label = Instance.new("TextLabel")
	label.Name = "Label"
	label.Size = UDim2.fromScale(1, 1)
	label.BackgroundTransparency = 1
	label.TextScaled = true
	label.Font = Enum.Font.GothamBold
	label.TextColor3 = Color3.new(1, 1, 1)
	label.TextStrokeTransparency = 0.3
	label.Text = "SHIP 0%"
	label.Parent = board

	local prompt = Instance.new("ProximityPrompt")
	prompt.Name = "RepairPrompt"
	prompt.ObjectText = "Escape Ship"
	prompt.ActionText = "Repair"
	prompt.HoldDuration = 0.25
	prompt.MaxActivationDistance = 16
	prompt.RequiresLineOfSight = false
	prompt.Parent = body
	return body
end

-- Returns { shipBody = Part, cratePositions = { Vector3 } }
function World.build()
	folder = Instance.new("Folder")
	folder.Name = "Station"
	folder.Parent = workspace

	local base, wh = Config.BASE, Config.WAREHOUSE
	room(base, Color3.fromRGB(70, 80, 95), Color3.fromRGB(120, 130, 145), false, true)
	room(wh, Color3.fromRGB(75, 68, 60), Color3.fromRGB(110, 100, 90), true, false)

	-- Corridor between the two door planes.
	local x1, x2 = Config.DOOR_PLANES[1], Config.DOOR_PLANES[2]
	local len = x2 - x1
	local cx = (x1 + x2) / 2
	local half = Config.DOOR_WIDTH / 2 + 1
	part({
		Name = "Floor",
		Size = Vector3.new(len, 1, half * 2),
		Position = Vector3.new(cx, -0.5, 0),
		Color = Color3.fromRGB(55, 60, 70),
		Material = Enum.Material.DiamondPlate,
	})
	wallX(cx, -half, len, Color3.fromRGB(95, 100, 110))
	wallX(cx, half, len, Color3.fromRGB(95, 100, 110))

	sign("ZONE 1  BASE", Vector3.new(x1 - 1.5, 10, -16), Enum.NormalId.Left, Color3.fromRGB(110, 255, 140))
	sign("ZONE 2  WAREHOUSE", Vector3.new(x2 + 1.5, 10, -16), Enum.NormalId.Right, Color3.fromRGB(110, 255, 140))

	local spawn = Instance.new("SpawnLocation")
	spawn.Anchored = true
	spawn.Size = Vector3.new(10, 1, 10)
	spawn.Position = Vector3.new(8, 0.5, 14)
	spawn.Color = Color3.fromRGB(90, 220, 255)
	spawn.Material = Enum.Material.Neon
	spawn.TopSurface = Enum.SurfaceType.Smooth
	spawn.Parent = folder

	-- Warehouse shelves (cover) and crate spots between them.
	local cratePositions = {}
	for row = -1, 1 do
		for col = 0, 3 do
			local x = wh.cx - 30 + col * 22
			local z = row * 24
			if row ~= 0 then
				part({
					Name = "Shelf",
					Size = Vector3.new(14, 9, 3),
					Position = Vector3.new(x, 4.5, z),
					Color = Color3.fromRGB(60, 62, 70),
				})
			end
			table.insert(cratePositions, Vector3.new(x, 2, z + (row == 0 and 0 or -row * 6)))
		end
	end

	return { shipBody = buildShip(), cratePositions = cratePositions }
end

function World.inBase(pos: Vector3): boolean
	local b = Config.BASE
	return math.abs(pos.X - b.cx) <= b.sx / 2 and math.abs(pos.Z - b.cz) <= b.sz / 2
end

return World
