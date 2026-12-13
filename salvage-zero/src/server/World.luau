-- Builds the station from code: base (zone 1), corridor, warehouse (zone 2).
local Lighting = game:GetService("Lighting")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local TweenService = game:GetService("TweenService")
local Config = require(ReplicatedStorage.Shared.Config)
local Models = require(script.Parent.Models)

local World = {}

local WALL_H = 20
local DOOR_H = 11.5
local WALL_T = 2

local DARK = Color3.fromRGB(38, 42, 52)
local ORANGE = Color3.fromRGB(206, 104, 36)
local LAMP_DAY = Color3.fromRGB(190, 210, 230)
local LAMP_NIGHT = Color3.fromRGB(255, 70, 55)

local folder: Folder
local shipModel: Model
local lamps: { { strip: Part, light: PointLight } } = {}
local rng = Random.new(7)
local pedestalCanister: Model? = nil
local pedestalFull = true
local bandColor: Color3? = nil -- painted stripe on the walls built next
local lids: { [Part]: { model: Model, hinge: CFrame, angle: number, token: number } } = {}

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

local function neon(props: { [string]: any }): Part
	props.Material = Enum.Material.Neon
	props.CanCollide = false
	props.CastShadow = false
	return part(props)
end

-- One wall piece with a dark skirting and a glowing accent line.
-- alongX: true when the wall runs along the X axis.
local function wallPiece(center: Vector3, len: number, alongX: boolean, color: Color3, accent: Color3)
	local function size(l: number, h: number, t: number): Vector3
		return if alongX then Vector3.new(l, h, t) else Vector3.new(t, h, l)
	end
	part({ Name = "Wall", Size = size(len, WALL_H, WALL_T), Position = center, Color = color })
	part({
		Name = "Skirting",
		Size = size(len, 1.6, WALL_T + 0.6),
		Position = Vector3.new(center.X, 0.8, center.Z),
		Color = DARK,
	})
	part({
		Name = "Cap",
		Size = size(len, 0.8, WALL_T + 0.6),
		Position = Vector3.new(center.X, WALL_H + 0.4, center.Z),
		Color = DARK,
	})
	if bandColor then
		part({
			Name = "Band",
			Size = size(len, 1.3, WALL_T + 0.2),
			Position = Vector3.new(center.X, 3, center.Z),
			Color = bandColor,
			Material = Enum.Material.SmoothPlastic,
		})
	end
	neon({
		Name = "Accent",
		Size = size(len, 0.35, WALL_T + 0.3),
		Position = Vector3.new(center.X, 8.5, center.Z),
		Color = accent,
	})
end

local function wallX(x: number, z: number, len: number, color: Color3, accent: Color3)
	wallPiece(Vector3.new(x, WALL_H / 2, z), len, true, color, accent)
end

local function wallZ(x: number, cz: number, len: number, color: Color3, accent: Color3, door: boolean)
	if not door then
		wallPiece(Vector3.new(x, WALL_H / 2, cz), len, false, color, accent)
		return
	end
	local seg = (len - Config.DOOR_WIDTH) / 2
	local offset = Config.DOOR_WIDTH / 2 + seg / 2
	for _, sign in { -1, 1 } do
		wallPiece(Vector3.new(x, WALL_H / 2, cz + sign * offset), seg, false, color, accent)
		-- door post
		part({
			Name = "DoorPost",
			Size = Vector3.new(WALL_T + 1, WALL_H, 1.2),
			Position = Vector3.new(x, WALL_H / 2, cz + sign * (Config.DOOR_WIDTH / 2 + 0.6)),
			Color = DARK,
		})
	end
	part({
		Name = "DoorHeader",
		Size = Vector3.new(WALL_T + 1, WALL_H - DOOR_H, Config.DOOR_WIDTH),
		Position = Vector3.new(x, (WALL_H + DOOR_H) / 2, cz),
		Color = DARK,
	})
	neon({
		Name = "DoorLight",
		Size = Vector3.new(WALL_T + 1.3, 0.5, Config.DOOR_WIDTH - 1),
		Position = Vector3.new(x, DOOR_H - 0.2, cz),
		Color = Color3.fromRGB(90, 220, 255),
	})
end

-- Overhead beam (rests on the walls) with hanging lamps. No full ceiling, so
-- the phone camera can always see the player.
local function lampBeam(x: number, cz: number, lenZ: number, lampZs: { number })
	part({
		Name = "Beam",
		Size = Vector3.new(1.4, 1.4, lenZ),
		Position = Vector3.new(x, WALL_H + 1.5, cz),
		Color = DARK,
		CanCollide = false,
	})
	for _, z in lampZs do
		local strip = neon({
			Name = "Lamp",
			Size = Vector3.new(1.2, 0.4, 7),
			Position = Vector3.new(x, WALL_H + 0.6, cz + z),
			Color = LAMP_DAY,
		})
		local light = Instance.new("PointLight")
		light.Color = LAMP_DAY
		light.Brightness = 0.55
		light.Range = 46
		light.Shadows = false
		light.Parent = strip
		table.insert(lamps, { strip = strip, light = light })
	end
end

-- Open frame along X: low sill, posts and a header, with an invisible barrier,
-- so the planet outside can be seen.
local function windowWall(cx: number, z: number, len: number, color: Color3)
	part({ Name = "Sill", Size = Vector3.new(len, 3, WALL_T + 0.6), Position = Vector3.new(cx, 1.5, z), Color = DARK })
	part({
		Name = "SillTop",
		Size = Vector3.new(len, 0.5, WALL_T + 1),
		Position = Vector3.new(cx, 3.25, z),
		Color = ORANGE,
		Material = Enum.Material.SmoothPlastic,
	})
	part({
		Name = "Header",
		Size = Vector3.new(len, 2, WALL_T + 0.6),
		Position = Vector3.new(cx, WALL_H - 1, z),
		Color = color,
	})
	part({
		Name = "Cap",
		Size = Vector3.new(len, 0.8, WALL_T + 0.6),
		Position = Vector3.new(cx, WALL_H + 0.4, z),
		Color = DARK,
	})
	for i = 0, 4 do
		part({
			Name = "WindowPost",
			Size = Vector3.new(2.4, WALL_H, WALL_T + 1),
			Position = Vector3.new(cx - len / 2 + i * len / 4, WALL_H / 2, z),
			Color = DARK,
		})
	end
	part({
		Name = "WindowBarrier",
		Size = Vector3.new(len, WALL_H, 1),
		Position = Vector3.new(cx, WALL_H / 2, z),
		Transparency = 1,
		CastShadow = false,
	})
end

local function room(
	r,
	floorColor: Color3,
	wallColor: Color3,
	accent: Color3,
	doorWest: boolean,
	doorEast: boolean,
	openNorth: boolean?,
	southGap: { x: number, width: number, height: number }?
)
	part({
		Name = "Floor",
		Size = Vector3.new(r.sx, 1, r.sz),
		Position = Vector3.new(r.cx, -0.5, r.cz),
		Color = floorColor,
		Material = Enum.Material.DiamondPlate,
	})
	if openNorth then
		windowWall(r.cx, r.cz - r.sz / 2, r.sx, wallColor)
	else
		wallX(r.cx, r.cz - r.sz / 2, r.sx, wallColor, accent)
	end
	local south = r.cz + r.sz / 2
	if southGap then
		-- the wall runs on above the gap, so the panel that fills it looks like plain wall
		local gapLeft, gapRight = southGap.x - southGap.width / 2, southGap.x + southGap.width / 2
		local westEnd, eastEnd = r.cx - r.sx / 2, r.cx + r.sx / 2
		wallX((westEnd + gapLeft) / 2, south, gapLeft - westEnd, wallColor, accent)
		wallX((gapRight + eastEnd) / 2, south, eastEnd - gapRight, wallColor, accent)
		part({
			Name = "Wall",
			Size = Vector3.new(southGap.width, WALL_H - southGap.height, WALL_T),
			Position = Vector3.new(southGap.x, (WALL_H + southGap.height) / 2, south),
			Color = wallColor,
		})
		part({
			Name = "Cap",
			Size = Vector3.new(southGap.width, 0.8, WALL_T + 0.6),
			Position = Vector3.new(southGap.x, WALL_H + 0.4, south),
			Color = DARK,
		})
		neon({
			Name = "Accent",
			Size = Vector3.new(southGap.width, 0.35, WALL_T + 0.3),
			Position = Vector3.new(southGap.x, 8.5, south),
			Color = accent,
		})
	else
		wallX(r.cx, south, r.sx, wallColor, accent)
	end
	wallZ(r.cx - r.sx / 2, r.cz, r.sz, wallColor, accent, doorWest)
	wallZ(r.cx + r.sx / 2, r.cz, r.sz, wallColor, accent, doorEast)
end

local function sign(text: string, position: Vector3, face: Enum.NormalId, color: Color3)
	local p = part({
		Name = "Sign",
		Size = Vector3.new(0.5, 4, 20),
		Position = position,
		Color = Color3.fromRGB(14, 16, 22),
		CanCollide = false,
	})
	local gui = Instance.new("SurfaceGui")
	gui.Face = face
	gui.LightInfluence = 0
	gui.SizingMode = Enum.SurfaceGuiSizingMode.FixedSize
	gui.CanvasSize = Vector2.new(500, 100)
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

-- Storage rack with boxes on it.
local function rack(x: number, z: number)
	local metal = Color3.fromRGB(70, 76, 88)
	for _, dx in { -6.7, 6.7 } do
		for _, dz in { -1.5, 1.5 } do
			part({
				Name = "RackPost",
				Size = Vector3.new(0.6, 10, 0.6),
				Position = Vector3.new(x + dx, 5, z + dz),
				Color = metal,
			})
		end
	end
	local boxColors = {
		Color3.fromRGB(176, 142, 96),
		Color3.fromRGB(96, 112, 128),
		Color3.fromRGB(60, 132, 128),
		Color3.fromRGB(150, 76, 60),
	}
	for _, y in { 0.6, 3.6, 6.6, 9.8 } do
		part({ Name = "RackShelf", Size = Vector3.new(14, 0.4, 3.6), Position = Vector3.new(x, y, z), Color = metal })
		if y < 9 then
			local bx = -5.5
			while bx < 5 do
				local w = rng:NextNumber(1.6, 3)
				local h = rng:NextNumber(1.2, 2.4)
				if rng:NextNumber() < 0.75 then
					part({
						Name = "Box",
						Size = Vector3.new(w, h, 2.6),
						Position = Vector3.new(x + bx + w / 2, y + 0.2 + h / 2, z),
						Color = boxColors[rng:NextInteger(1, #boxColors)],
						Material = Enum.Material.SmoothPlastic,
						CanCollide = false,
					})
				end
				bx += w + 0.5
			end
		end
	end
end

-- Supply crate: dark metal box, orange lid, glowing band. Children follow the
-- main part's open/closed state (see Main).
function World.makeCrate(pos: Vector3): Part
	local crate = part({
		Name = "Crate",
		Size = Vector3.new(4.2, 3.2, 3),
		Position = Vector3.new(pos.X, 1.6, pos.Z),
		Color = Color3.fromRGB(62, 70, 80),
	})
	part({
		Name = "Lid",
		Parent = crate,
		Size = Vector3.new(4.4, 0.6, 4.4),
		Position = Vector3.new(pos.X, 3.9, pos.Z),
		Color = Color3.fromRGB(240, 150, 40),
	})
	neon({
		Name = "Band",
		Parent = crate,
		Size = Vector3.new(4.15, 0.45, 4.15),
		Position = Vector3.new(pos.X, 2.2, pos.Z),
		Color = Color3.fromRGB(255, 180, 70),
	})
	for _, dx in { -1.9, 1.9 } do
		for _, dz in { -1.9, 1.9 } do
			part({
				Name = "Corner",
				Parent = crate,
				Size = Vector3.new(0.5, 3.7, 0.5),
				Position = Vector3.new(pos.X + dx, 1.85, pos.Z + dz),
				Color = DARK,
			})
		end
	end
	return crate
end

local function buildShip(): Part
	local model = Instance.new("Model")
	model.Name = "Ship"
	model.Parent = folder
	shipModel = model
	local white = Color3.fromRGB(196, 202, 212)
	local grey = Color3.fromRGB(74, 80, 92)
	local orange = Color3.fromRGB(255, 120, 40)
	local sx = -18

	-- landing pad
	part({
		Name = "Pad",
		Parent = model,
		Size = Vector3.new(30, 0.2, 44),
		Position = Vector3.new(sx, 0.1, -12),
		Color = Color3.fromRGB(32, 36, 44),
	})
	for _, dx in { -14.5, 14.5 } do
		neon({
			Name = "PadLine",
			Parent = model,
			Size = Vector3.new(0.6, 0.1, 44),
			Position = Vector3.new(sx + dx, 0.25, -12),
			Color = Color3.fromRGB(255, 200, 40),
		})
	end

	local body = part({
		Name = "Body",
		Parent = model,
		Size = Vector3.new(12, 9, 24),
		Position = Vector3.new(sx, 7.5, -10),
		Color = white,
	})
	part({
		Name = "Stripe",
		Parent = model,
		Size = Vector3.new(12.3, 1.4, 24.1),
		Position = Vector3.new(sx, 5.2, -10),
		Color = orange,
	})
	part({
		Name = "Nose1",
		Parent = model,
		Size = Vector3.new(9.5, 7, 6),
		Position = Vector3.new(sx, 7.2, -25),
		Color = white,
	})
	part({
		Name = "Nose2",
		Parent = model,
		Size = Vector3.new(6, 4.5, 4),
		Position = Vector3.new(sx, 6.8, -30),
		Color = orange,
	})
	neon({
		Name = "Window",
		Parent = model,
		Size = Vector3.new(12.4, 2.6, 7),
		Position = Vector3.new(sx, 9.6, -17),
		Color = Color3.fromRGB(90, 220, 255),
	})
	part({
		Name = "Fin",
		Parent = model,
		Size = Vector3.new(1, 6, 8),
		Position = Vector3.new(sx, 15, -2),
		Color = orange,
	})
	for _, side in { -1, 1 } do
		part({
			Name = "Wing",
			Parent = model,
			Size = Vector3.new(9, 1, 12),
			Position = Vector3.new(sx + side * 10.5, 6, -3),
			Color = white,
		})
		part({
			Name = "WingTip",
			Parent = model,
			Size = Vector3.new(1, 3, 12),
			Position = Vector3.new(sx + side * 15, 7, -3),
			Color = orange,
		})
		part({
			Name = "Engine",
			Parent = model,
			Size = Vector3.new(4.5, 4.5, 7),
			Position = Vector3.new(sx + side * 3.4, 7, 5),
			Color = grey,
		})
		neon({
			Name = "EngineGlow",
			Parent = model,
			Size = Vector3.new(3.4, 3.4, 0.6),
			Position = Vector3.new(sx + side * 3.4, 7, 8.6),
			Color = Color3.fromRGB(255, 150, 60),
		})
		for _, dz in { -19, -1 } do
			part({
				Name = "Leg",
				Parent = model,
				Size = Vector3.new(1.4, 3, 1.4),
				Position = Vector3.new(sx + side * 4.5, 1.6, dz),
				Color = grey,
			})
			part({
				Name = "Foot",
				Parent = model,
				Size = Vector3.new(3, 0.5, 3),
				Position = Vector3.new(sx + side * 4.5, 0.45, dz),
				Color = grey,
			})
		end
	end

	local board = Instance.new("BillboardGui")
	board.Name = "Status"
	board.Size = UDim2.fromScale(12, 3) -- in studs, so it shrinks with distance
	board.StudsOffset = Vector3.new(0, 12, 0)
	board.AlwaysOnTop = false
	board.MaxDistance = 90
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
	prompt.HoldDuration = 0 -- one tap: holding was easy to miss on a phone
	prompt.MaxActivationDistance = 18
	prompt.RequiresLineOfSight = false
	prompt.Parent = body
	return body
end

local function buildSky()
	local sky = Instance.new("Sky")
	sky.StarCount = 5000
	sky.CelestialBodiesShown = false
	sky.Parent = Lighting

	local bloom = Instance.new("BloomEffect")
	bloom.Intensity = 0.12
	bloom.Size = 14
	bloom.Threshold = 2.4
	bloom.Parent = Lighting

	local grade = Instance.new("ColorCorrectionEffect")
	grade.Contrast = 0.04
	grade.Saturation = 0.05
	grade.TintColor = Color3.fromRGB(255, 255, 255)
	grade.Parent = Lighting

	part({
		Name = "Moon",
		Shape = Enum.PartType.Ball,
		Size = Vector3.new(120, 120, 120),
		Position = Vector3.new(-520, 320, -900),
		Color = Color3.fromRGB(186, 186, 196),
		Material = Enum.Material.Slate,
		CanCollide = false,
		CastShadow = false,
	})
end

-- Secret room behind the Cargo Bay's south wall. The door is a wall-coloured panel
-- (its own model) that sinks into the floor; the cache lid is its own part.
World.SECRET = { x = Config.WAREHOUSE.cx, width = 8, height = 8 }
local SECRET_Z = Config.WAREHOUSE.cz + Config.WAREHOUSE.sz / 2 -- the wall line
World.SECRET_DOOR = Vector3.new(World.SECRET.x, 3, SECRET_Z - 2.5) -- where to stand to push it
World.SECRET_CACHE = Vector3.new(World.SECRET.x, 2, SECRET_Z + 10)
local secretDoor: Model? = nil
local secretSeam: Part? = nil
local secretLid: Part? = nil
local secretGlow: Part? = nil
local secretToken = 0

local function buildSecretRoom(wallColor: Color3)
	local s = World.SECRET
	local depth, width, height = 15, 18, 12
	local cz = SECRET_Z + WALL_T / 2 + depth / 2
	local purple = Color3.fromRGB(190, 70, 255)
	part({
		Name = "SecretFloor",
		Size = Vector3.new(width, 1, depth + 1), -- reaches under the wall, up to the Cargo Bay floor
		Position = Vector3.new(s.x, -0.5, cz - 0.5),
		Color = Color3.fromRGB(46, 40, 58),
		Material = Enum.Material.DiamondPlate,
	})
	for _, wall in
		{
			{ Vector3.new(width + 2, height, 1), Vector3.new(s.x, height / 2, cz + depth / 2 + 0.5) },
			{ Vector3.new(1, height, depth), Vector3.new(s.x - width / 2 - 0.5, height / 2, cz) },
			{ Vector3.new(1, height, depth), Vector3.new(s.x + width / 2 + 0.5, height / 2, cz) },
		}
	do
		part({ Name = "SecretWall", Size = wall[1], Position = wall[2], Color = Color3.fromRGB(58, 52, 72) })
	end
	for _, dx in { -width / 2 + 0.2, width / 2 - 0.2 } do
		neon({
			Name = "SecretStrip",
			Size = Vector3.new(0.3, 0.4, depth - 2),
			Position = Vector3.new(s.x + dx, 6, cz),
			Color = purple,
		})
	end
	local lamp = part({
		Name = "SecretLamp",
		Size = Vector3.new(1, 1, 1),
		Position = Vector3.new(s.x, 9, cz),
		Transparency = 1,
		CanCollide = false,
	})
	local light = Instance.new("PointLight")
	light.Color = purple
	light.Range = 26
	light.Brightness = 1.4
	light.Parent = lamp

	-- the door: looks like the wall around it
	local door = Instance.new("Model")
	door.Name = "SecretDoor"
	local panel = part({
		Name = "Panel",
		Size = Vector3.new(s.width, s.height, WALL_T),
		Position = Vector3.new(s.x, s.height / 2, SECRET_Z),
		Color = wallColor,
		Parent = door,
	})
	part({
		Name = "Skirting",
		Size = Vector3.new(s.width, 1.6, WALL_T + 0.6),
		Position = Vector3.new(s.x, 0.8, SECRET_Z),
		Color = DARK,
		Parent = door,
	})
	door.PrimaryPart = panel
	door.Parent = folder
	secretDoor = door
	-- a faint glowing seam, lit only while the cache is waiting
	secretSeam = neon({
		Name = "SecretSeam",
		Size = Vector3.new(0.25, s.height - 2, 0.2),
		Position = Vector3.new(s.x - s.width / 2 + 0.3, s.height / 2 + 0.6, SECRET_Z - WALL_T / 2 - 0.05),
		Color = purple,
		Transparency = 1,
		Parent = door,
	})

	-- the cache: a chest whose lid is its own part
	local c = World.SECRET_CACHE
	part({
		Name = "CacheBody",
		Size = Vector3.new(5, 2.4, 3.4),
		Position = Vector3.new(c.X, 1.2, c.Z),
		Color = Color3.fromRGB(52, 46, 70),
	})
	part({
		Name = "CacheBand",
		Size = Vector3.new(5.2, 0.5, 3.6),
		Position = Vector3.new(c.X, 1.9, c.Z),
		Color = Color3.fromRGB(240, 190, 40),
		Material = Enum.Material.SmoothPlastic,
		CanCollide = false,
	})
	secretLid = part({
		Name = "CacheLid",
		Size = Vector3.new(5.2, 0.8, 3.6),
		Position = Vector3.new(c.X, 2.8, c.Z),
		Color = Color3.fromRGB(150, 60, 210),
		CanCollide = false,
	})
	secretGlow = neon({
		Name = "CacheGlow",
		Shape = Enum.PartType.Ball,
		Size = Vector3.new(1.6, 1.6, 1.6),
		Position = Vector3.new(c.X, 4.6, c.Z),
		Color = Color3.fromRGB(255, 210, 90),
		Transparency = 1,
	})
end

-- Opens (sinks) or closes the hidden door.
function World.setSecretDoor(open: boolean)
	local door = secretDoor
	if not door then
		return
	end
	secretToken += 1
	local token = secretToken
	local s = World.SECRET
	local from = door:GetPivot().Position.Y
	local to = if open then -s.height / 2 - 0.3 else s.height / 2
	for _, child in door:GetChildren() do
		if child:IsA("BasePart") and child.Name ~= "SecretSeam" then
			child.CanCollide = not open
		end
	end
	task.spawn(function()
		local t0 = os.clock()
		while secretToken == token do
			local a = math.min(1, (os.clock() - t0) / 1.2)
			door:PivotTo(CFrame.new(s.x, from + (to - from) * a, SECRET_Z))
			if a >= 1 then
				break
			end
			task.wait()
		end
	end)
end

-- The seam glows and the cache shines while there is something to find.
function World.setSecretCache(full: boolean)
	if secretSeam then
		secretSeam.Transparency = if full then 0.35 else 1
	end
	if secretGlow then
		secretGlow.Transparency = if full then 0.1 else 1
	end
	local lid = secretLid
	if lid then
		local c = World.SECRET_CACHE
		-- closed: flat on the chest; open: tipped back on its rear edge
		lid.CFrame = if full
			then CFrame.new(c.X, 2.8, c.Z)
			else CFrame.new(c.X, 3.9, c.Z + 2) * CFrame.Angles(math.rad(-70), 0, 0)
	end
end

-- True for a spot inside the secret room.
function World.inSecretRoom(pos: Vector3): boolean
	return pos.Z > SECRET_Z + 0.5 and math.abs(pos.X - World.SECRET.x) < 10
end

-- Returns { shipBody = Part, cratePositions = { Vector3 } }
-- Zone 3, the Medical Bay: east of the Cargo Bay, behind a door that the team
-- unlocks with scrap. A med station (heal), a clone vat (team life) and med crates.
local MED = Config.MEDBAY
local MED_WEST = MED.cx - MED.sx / 2 -- the Cargo Bay's east wall
World.MED_DOOR = Vector3.new(MED_WEST - 4, 4, 0) -- where to stand to unlock it
World.MED_STATION = Vector3.new(MED.cx - 16, 3, -14)
World.MED_VAT = Vector3.new(MED.cx + 16, 3, -14)
local medDoor: { { part: Part, closed: Vector3 } } = {}

local function buildMedBay(): { Vector3 }
	local wall = Color3.fromRGB(196, 202, 206)
	local white = Color3.fromRGB(236, 238, 240)
	local green = Color3.fromRGB(90, 255, 150)
	local red = Color3.fromRGB(255, 70, 60)
	part({
		Name = "Floor",
		Size = Vector3.new(MED.sx, 1, MED.sz),
		Position = Vector3.new(MED.cx, -0.5, MED.cz),
		Color = Color3.fromRGB(150, 158, 164),
		Material = Enum.Material.DiamondPlate,
	})
	wallX(MED.cx, MED.cz - MED.sz / 2, MED.sx, wall, green)
	wallX(MED.cx, MED.cz + MED.sz / 2, MED.sx, wall, green)
	wallZ(MED.cx + MED.sx / 2, MED.cz, MED.sz, wall, green, false)
	for _, x in { MED.cx - 18, MED.cx + 18 } do
		lampBeam(x, MED.cz, MED.sz, { -15, 15 })
	end
	sign("ZONE 3  -  MEDICAL BAY", Vector3.new(MED_WEST - 1.8, 15, 0), Enum.NormalId.Left, green)
	sign("ZONE 3  -  MEDICAL BAY", Vector3.new(MED_WEST + 1.8, 15, 0), Enum.NormalId.Right, green)

	-- The door: its own parts, it sinks into the floor when unlocked.
	local function doorPart(props)
		local p = part(props)
		table.insert(medDoor, { part = p, closed = p.Position })
		return p
	end
	doorPart({
		Name = "MedDoor",
		Size = Vector3.new(WALL_T + 0.4, DOOR_H, Config.DOOR_WIDTH),
		Position = Vector3.new(MED_WEST, DOOR_H / 2, 0),
		Color = Color3.fromRGB(70, 76, 86),
	})
	doorPart({
		Name = "MedDoorStripe",
		Size = Vector3.new(WALL_T + 0.8, 1, Config.DOOR_WIDTH - 2),
		Position = Vector3.new(MED_WEST, 6.5, 0),
		Color = red,
		Material = Enum.Material.Neon,
		CanCollide = false,
	})
	for _, z in { -2.2, 2.2 } do
		doorPart({
			Name = "MedDoorCross",
			Size = if z < 0 then Vector3.new(WALL_T + 0.8, 3.2, 1) else Vector3.new(WALL_T + 0.8, 1, 3.2),
			Position = Vector3.new(MED_WEST, 3.2, 0),
			Color = white,
			Material = Enum.Material.SmoothPlastic,
			CanCollide = false,
		})
	end

	-- Med station: a pad with a green cross and a light post.
	local s = World.MED_STATION
	part({ Name = "MedPad", Size = Vector3.new(9, 0.6, 9), Position = Vector3.new(s.X, 0.3, s.Z), Color = white })
	neon({ Name = "MedCross", Size = Vector3.new(6, 0.2, 1.8), Position = Vector3.new(s.X, 0.7, s.Z), Color = green })
	neon({ Name = "MedCross", Size = Vector3.new(1.8, 0.2, 6), Position = Vector3.new(s.X, 0.7, s.Z), Color = green })
	part({ Name = "MedPost", Size = Vector3.new(1, 9, 1), Position = Vector3.new(s.X, 4.5, s.Z - 5.5), Color = DARK })
	local lamp = neon({
		Name = "MedLamp",
		Size = Vector3.new(3, 1, 1.4),
		Position = Vector3.new(s.X, 9, s.Z - 5.5),
		Color = green,
	})
	local light = Instance.new("PointLight")
	light.Color = green
	light.Range = 22
	light.Parent = lamp

	-- Clone vat: a glass tank with a glowing core.
	local v = World.MED_VAT
	part({ Name = "VatBase", Size = Vector3.new(7, 1.4, 7), Position = Vector3.new(v.X, 0.7, v.Z), Color = DARK })
	part({
		Name = "VatGlass",
		Size = Vector3.new(5.4, 9, 5.4),
		Position = Vector3.new(v.X, 5.9, v.Z),
		Color = Color3.fromRGB(120, 220, 255),
		Material = Enum.Material.Glass,
		Transparency = 0.55,
	})
	neon({
		Name = "VatCore",
		Size = Vector3.new(1.6, 5, 1.6),
		Position = Vector3.new(v.X, 5.5, v.Z),
		Color = Color3.fromRGB(90, 220, 255),
	})
	part({ Name = "VatCap", Size = Vector3.new(7, 1.2, 7), Position = Vector3.new(v.X, 11, v.Z), Color = ORANGE })

	-- Beds along the south wall.
	for _, x in { MED.cx - 24, MED.cx - 8, MED.cx + 8, MED.cx + 24 } do
		local z = MED.cz + MED.sz / 2 - 7
		part({ Name = "Bed", Size = Vector3.new(5, 1.6, 10), Position = Vector3.new(x, 0.8, z), Color = white })
		part({
			Name = "Pillow",
			Size = Vector3.new(3.6, 0.6, 2.4),
			Position = Vector3.new(x, 1.9, z + 3.2),
			Color = Color3.fromRGB(120, 200, 190),
			Material = Enum.Material.SmoothPlastic,
		})
	end

	local spots = {}
	for _, x in { MED.cx - 20, MED.cx, MED.cx + 20 } do
		for _, z in { 4, 16 } do
			table.insert(spots, Vector3.new(x, 2, z))
		end
	end
	return spots
end

function World.setMedDoor(open: boolean)
	for _, d in medDoor do
		if d.part.Name == "MedDoor" then
			d.part.CanCollide = not open
		end
		local goal = if open then d.closed - Vector3.new(0, DOOR_H + 1.5, 0) else d.closed
		TweenService:Create(d.part, TweenInfo.new(1.2, Enum.EasingStyle.Quad), { Position = goal }):Play()
	end
end

function World.build()
	folder = Instance.new("Folder")
	folder.Name = "Station"
	folder.Parent = workspace

	buildSky()

	local base, wh = Config.BASE, Config.WAREHOUSE
	local cyan = Color3.fromRGB(80, 210, 255)
	local amber = Color3.fromRGB(255, 176, 64)
	bandColor = ORANGE
	room(base, Color3.fromRGB(84, 80, 78), Color3.fromRGB(114, 110, 106), cyan, false, true, true)
	bandColor = nil
	local whWall = Color3.fromRGB(100, 94, 86)
	room(wh, Color3.fromRGB(78, 72, 66), whWall, amber, true, true, false, World.SECRET)
	buildSecretRoom(whWall)
	local medCratePositions = buildMedBay()

	for _, dx in { -40, -14, 12, 38 } do
		lampBeam(base.cx + dx, base.cz, base.sz, { -30, 0, 30 })
	end
	for _, x in { wh.cx - 36, wh.cx - 12, wh.cx + 12, wh.cx + 36 } do
		lampBeam(x, wh.cz, wh.sz, { -25, 0, 25 })
	end

	-- Corridor between the two door planes.
	local x1, x2 = Config.DOOR_PLANES[1], Config.DOOR_PLANES[2]
	local len = x2 - x1
	local cx = (x1 + x2) / 2
	local half = Config.DOOR_WIDTH / 2 + 1
	part({
		Name = "Floor",
		Size = Vector3.new(len, 1, half * 2),
		Position = Vector3.new(cx, -0.5, 0),
		Color = Color3.fromRGB(78, 84, 98),
		Material = Enum.Material.DiamondPlate,
	})
	wallX(cx, -half, len - WALL_T, Color3.fromRGB(92, 98, 112), cyan)
	wallX(cx, half, len - WALL_T, Color3.fromRGB(92, 98, 112), cyan)
	lampBeam(cx - 9, 0, half * 2, { 0 })
	lampBeam(cx + 9, 0, half * 2, { 0 })

	-- Guide lines on the floor from the base to the warehouse.
	for _, z in { -5, 5 } do
		part({
			Name = "GuideLine",
			Size = Vector3.new(96, 0.1, 0.7),
			Position = Vector3.new(48, 0.05, z),
			Color = Color3.fromRGB(255, 200, 40),
			Material = Enum.Material.SmoothPlastic,
			CanCollide = false,
		})
	end

	sign("ZONE 1  -  BASE", Vector3.new(x1 - 1.6, 11, -18), Enum.NormalId.Left, Color3.fromRGB(110, 255, 140))
	-- Hazard stripes across both doorways.
	for _, x in { x1 - 2.5, x2 + 2.5 } do
		for i = 0, 11 do
			part({
				Name = "Hazard",
				Size = Vector3.new(1.6, 0.1, 1),
				Position = Vector3.new(x, 0.06, -5.5 + i),
				Color = if i % 2 == 0 then Color3.fromRGB(240, 190, 40) else Color3.fromRGB(28, 30, 36),
				Material = Enum.Material.SmoothPlastic,
				CanCollide = false,
			})
		end
	end
	-- Warehouse pillars with an orange band and a cyan light.
	for _, x in { wh.cx - 33, wh.cx - 11, wh.cx + 11, wh.cx + 33 } do
		for _, z in { -wh.sz / 2 + 2.4, wh.sz / 2 - 2.4 } do
			part({
				Name = "Pillar",
				Size = Vector3.new(3, WALL_H + 1, 3),
				Position = Vector3.new(x, (WALL_H + 1) / 2, z),
				Color = Color3.fromRGB(96, 94, 92),
			})
			part({
				Name = "PillarBand",
				Size = Vector3.new(3.2, 1.6, 3.2),
				Position = Vector3.new(x, 10.5, z),
				Color = ORANGE,
				Material = Enum.Material.SmoothPlastic,
				CanCollide = false,
			})
			neon({
				Name = "PillarLight",
				Size = Vector3.new(0.8, 2.2, 3.15),
				Position = Vector3.new(x, 7, z),
				Color = cyan,
			})
		end
	end

	sign("ZONE 2  -  CARGO BAY", Vector3.new(x2 + 1.6, 11, -18), Enum.NormalId.Right, Color3.fromRGB(255, 200, 90))

	local spawn = Instance.new("SpawnLocation")
	spawn.Anchored = true
	spawn.Size = Vector3.new(10, 0.4, 10)
	spawn.Position = Vector3.new(8, 0.2, 16)
	spawn.Color = Color3.fromRGB(50, 120, 150)
	spawn.Material = Enum.Material.Metal
	spawn.TopSurface = Enum.SurfaceType.Smooth
	spawn.Parent = folder

	-- Warehouse racks (cover) and crate spots between them.
	local cratePositions = {}
	for row = -1, 1 do
		for col = 0, 3 do
			local x = wh.cx - 30 + col * 22
			local z = row * 26
			if row ~= 0 then
				rack(x, z)
			end
			table.insert(cratePositions, Vector3.new(x, 2, z + (if row == 0 then 0 else -row * 7)))
		end
	end

	return { shipBody = buildShip(), cratePositions = cratePositions, medCratePositions = medCratePositions }
end

local function poseLid(lid, angle: number)
	lid.angle = angle
	-- hinge along the back edge; the lid model's pivot is its bottom centre
	lid.model:PivotTo(lid.hinge * CFrame.Angles(math.rad(angle), 0, 0) * CFrame.new(0, -0.1, -1.6))
end

-- Swings a supply case's lid open or shut (no-op until the models have loaded).
function World.setCrateLid(crate: Part, open: boolean)
	local lid = lids[crate]
	if not lid then
		return
	end
	lid.token += 1
	local token = lid.token
	local from, to = lid.angle, if open then 100 else 0
	task.spawn(function()
		local t = 0
		while t < 1 and lid.token == token do
			t = math.min(1, t + RunService.Heartbeat:Wait() / 0.4)
			poseLid(lid, from + (to - from) * (1 - (1 - t) ^ 2))
		end
	end)
end

-- Swaps the block placeholders for the 3D models and dresses the base as the
-- Home Hangar (art/concept/01). Yields while the models load, so run it in its
-- own thread after World.build. Moving pieces are separate models.
function World.decorate(crates: { Part })
	local function at(x: number, z: number, yaw: number?): CFrame
		return CFrame.new(x, 0, z) * CFrame.Angles(0, math.rad(yaw or 0), 0)
	end
	local function up(cframe: CFrame, y: number): CFrame
		return cframe + Vector3.new(0, y, 0)
	end

	-- Escape ship on its landing ring: keep an invisible body (prompt, label, collision).
	local base = Config.BASE
	local westX, northZ, southZ = base.cx - base.sx / 2, base.cz - base.sz / 2, base.cz + base.sz / 2
	local sx, sz = -32, -12 -- where the ship stands
	if Models.place("ship", at(sx, sz), shipModel) then
		for _, child in shipModel:GetChildren() do
			if child:IsA("BasePart") and child.Name ~= "Body" then
				child:Destroy()
			end
		end
		local body = shipModel:FindFirstChild("Body") :: Part
		body.Transparency = 1
		body.Size = Vector3.new(10, 7, 26)
		body.Position = Vector3.new(sx, 6.5, sz)
		Models.place("pad", up(at(sx, sz), 0.05), folder)
		Models.place("scaffold", at(sx + 18, sz - 3), folder, true)
	end

	-- Ringed planet outside the open north side.
	Models.place("planet", CFrame.new(120, -240, -1500), folder)

	-- Supply cases: the crate part stays as an invisible hit box, the lid is its own model.
	if Models.get("case") and Models.get("case_lid") then
		for _, crate in crates do
			for _, child in crate:GetChildren() do
				if child:IsA("BasePart") then
					child:Destroy()
				end
			end
			local cf = CFrame.new(crate.Position.X, 0, crate.Position.Z)
			Models.place("case", cf, folder)
			local lidModel = Models.place("case_lid", cf, folder) :: Model
			local lid = { model = lidModel, hinge = cf * CFrame.new(0, 2.2, 1.5), angle = 0, token = 0 }
			lids[crate] = lid
			crate:SetAttribute("Hidden", true)
			crate.Transparency = 1
			crate.CanCollide = true
			poseLid(lid, if crate:GetAttribute("Open") == true then 100 else 0)
		end
	end

	-- West wall: suit lockers and banners. East wall: trader stall.
	Models.place("lockers", at(westX + 3.2, 24, -90), folder, true)
	Models.place("banner", up(at(westX + 1.5, 4, -90), 6), folder)
	Models.place("banner", up(at(westX + 1.5, -24, -90), 6), folder)
	local stallCF = at(30.4, 20, -90) -- counter and trader face the room (it faced the wall until build 59)
	Models.place("stall", stallCF, folder, true)
	local bot = Models.place("trader_bot", stallCF, folder)

	-- Walkway to the east door.
	for _, z in { -7.5, 7.5 } do
		Models.place("railing", at(30.8, z), folder, true)
		Models.place("lamp", at(26.8, z), folder, true)
	end
	Models.place("kiosk", at(16, 10, 180), folder, true)

	-- Overhead crane with a hanging load.
	local craneAt = at(25, -15, 90)
	local load: Model? = nil
	if Models.place("crane", up(craneAt, 6), folder) then
		part({
			Name = "CranePost",
			Size = Vector3.new(1.4, 12, 1.4),
			Position = Vector3.new(16.6, 6, -15),
			Color = DARK,
		})
		load = Models.place("crane_load", up(craneAt, 2.5), folder)
	end

	-- Props.
	Models.place("generator", at(westX + 12, southZ - 8), folder, true)
	Models.place("tanks", at(31.5, -24, 90), folder, true)
	Models.place("console", at(1, northZ + 3.5, 180), folder, true)
	Models.place("console", at(9, northZ + 3.5, 180), folder, true)
	for _, b in { { 30.5, northZ + 4, 0 }, { 27.8, northZ + 3.5, 40 }, { 30.8, northZ + 7, 110 } } do
		Models.place("barrel", at(b[1], b[2], b[3]), folder, true)
	end
	for _, c in
		{
			{ westX + 21, southZ - 5, 0 },
			{ westX + 24, southZ - 4, 25 },
			{ 16, northZ + 5, 10 },
			{ 30, southZ - 4, -15 },
		}
	do
		Models.place("canister", at(c[1], c[2], c[3]), folder, true)
	end
	Models.place("case", at(19, -8, 20), folder, true)
	Models.place("case_lid", up(at(19, -8, 20), 2.2), folder)
	Models.place("toolbox", at(sx + 19, sz + 6, 200), folder, true)
	Models.place("spool", at(westX + 5, -4), folder, true)
	for _, c in { { sx + 22, sz - 10 }, { sx + 9, sz + 21 }, { sx - 10, sz + 21 }, { 21, -11 } } do
		Models.place("cone", at(c[1], c[2]), folder)
	end

	-- Warehouse dressed as the Cargo Bay (art/concept/02): stacked containers along
	-- the end walls, a gantry crane whose claw travels, a tipped forklift.
	local wh = Config.WAREHOUSE
	local west, east = wh.cx - wh.sx / 2, wh.cx + wh.sx / 2
	local rust = Color3.fromRGB(196, 84, 44)
	local teal = Color3.fromRGB(46, 128, 126)
	local red = Color3.fromRGB(150, 52, 46)
	for _, c in
		{
			{ west + 5, -23, 0, rust },
			{ west + 5, -23, 6.1, teal },
			{ west + 5, 23, 0, teal },
			{ east - 4.5, -24, 0, rust },
			{ east - 4.5, -24, 6.1, red },
			{ west + 5, 23, 6.1, rust }, -- (the east wall's middle is the Medical Bay door)
			{ east - 4.5, 24, 0, red },
			{ east - 4.5, 24, 6.1, rust },
		}
	do
		Models.place("cargo", up(at(c[1], c[2], if c[3] > 0 then 180 else 0), c[3]), folder, c[3] == 0, c[4])
	end
	Models.place("forklift", at(wh.cx + 14, 10, 90), folder, true)
	Models.place("barrier", at(west + 10, -11), folder, true)
	Models.place("barrier", at(west + 10, 11), folder, true)
	Models.place("beacon", at(wh.cx - 8, -10), folder, true)
	Models.place("beacon", at(wh.cx + 14, -10), folder, true)
	local pedestalAt = at(wh.cx - 8, 10)
	local floating: Model? = nil
	if Models.place("pedestal", pedestalAt, folder, true) then
		floating = Models.place("canister", up(pedestalAt, 2.2), folder)
		pedestalCanister = floating
		World.setPedestal(pedestalFull)
	end

	local beamZ, beamY = -9.5, 13
	part({
		Name = "GantryBeam",
		Size = Vector3.new(wh.sx - 2, 1.6, 1.8),
		Position = Vector3.new(wh.cx, beamY, beamZ),
		Color = Color3.fromRGB(226, 166, 30),
		CanCollide = false,
	})
	for _, x in { west + 1.5, east - 1.5 } do
		part({
			Name = "GantryEnd",
			Size = Vector3.new(1.2, 3, 3),
			Position = Vector3.new(x, beamY, beamZ),
			Color = DARK,
			CanCollide = false,
		})
	end
	local claw = Models.place("claw", CFrame.new(wh.cx, beamY - 7.8, beamZ), folder)
	for _, b in
		{
			{ west + 4, -36, 0 },
			{ west + 6.6, -37, 70 },
			{ west + 4, 36, 20 },
			{ east - 4, -36, 0 },
			{ east - 6, -33.5, 150 },
			{ east - 4, 36, 60 },
			{ east - 6.5, 36.5, 200 },
		}
	do
		Models.place("barrel", at(b[1], b[2], b[3]), folder, true)
	end

	-- Idle motion: the trader bobs behind the counter, the crane load sways.
	RunService.Heartbeat:Connect(function()
		local t = os.clock()
		if bot then
			bot:PivotTo(
				stallCF
					* CFrame.new(0, 0.15 + math.sin(t * 2) * 0.12, 0)
					* CFrame.Angles(0, math.sin(t * 0.7) * 0.35, 0)
			)
		end
		if claw then
			-- travels the length of the beam and back, about once a minute
			claw:PivotTo(CFrame.new(wh.cx + math.sin(t * 0.1) * (wh.sx / 2 - 8), beamY - 7.8, beamZ))
		end
		if floating then
			floating:PivotTo(up(pedestalAt, 2.2 + math.sin(t * 1.6) * 0.3) * CFrame.Angles(0, t * 0.6, 0))
		end
		if load then
			load:PivotTo(up(craneAt, 2.5 + math.sin(t * 0.9) * 0.25) * CFrame.Angles(0, math.sin(t * 0.5) * 0.3, 0))
		end
	end)
end

-- The canister floating over the cargo bay pedestal: shown while it can be taken.
World.PEDESTAL = Vector3.new(Config.WAREHOUSE.cx - 8, 0, 10)
function World.setPedestal(full: boolean)
	pedestalFull = full
	if pedestalCanister then
		pedestalCanister.Parent = if full then folder else nil
	end
end

-- Station lamps: white by day, dim red emergency light at night.
function World.setNight(night: boolean)
	local color = if night then LAMP_NIGHT else LAMP_DAY
	local info = TweenInfo.new(3)
	for _, lamp in lamps do
		TweenService:Create(lamp.strip, info, { Color = color }):Play()
		TweenService:Create(lamp.light, info, { Color = color, Brightness = if night then 0.45 else 0.55 }):Play()
	end
end

function World.inBase(pos: Vector3): boolean
	local b = Config.BASE
	return math.abs(pos.X - b.cx) <= b.sx / 2 and math.abs(pos.Z - b.cz) <= b.sz / 2
end

return World
