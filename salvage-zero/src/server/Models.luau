-- Loads the 3D models made by art/models.py (uploaded as Roblox Model assets)
-- and places copies in the world. Part names carry their look:
--   <Label>_<RRGGBB>[_Neon|_Metal|_Shiny]
local InsertService = game:GetService("InsertService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Models = {}

-- size = longest side in studs
local ASSETS = {
	ship = { id = 109369437623066, size = 32 }, -- art/hangar.py "ship2"
	pad = { id = 97105419766425, size = 38 },
	scaffold = { id = 70514995291364, size = 6.2 },
	case = { id = 129603834781124, size = 4.2 },
	case_lid = { id = 105780399818352, size = 4.2 },
	canister = { id = 120805790451708, size = 2.7 },
	railing = { id = 123767314098786, size = 6.4 },
	lamp = { id = 90506700001634, size = 3.5 },
	kiosk = { id = 93311716518305, size = 4 },
	lockers = { id = 111320804009698, size = 17.4 },
	stall = { id = 110363748360661, size = 10.4 },
	trader_bot = { id = 110137357192319, size = 4.8 },
	crane = { id = 94154938310655, size = 18 },
	crane_load = { id = 72283376752942, size = 3.6 },
	toolbox = { id = 104585236740824, size = 3.6 },
	spool = { id = 78862522984017, size = 4.4 },
	cone = { id = 108347951181787, size = 1.8 },
	banner = { id = 122602204453644, size = 8.7 },
	planet = { id = 135128373285216, size = 1400 },
	cargo = { id = 128192102498732, size = 14.1 }, -- art/cargo.py
	claw = { id = 125605051992758, size = 7 },
	forklift = { id = 110170275456145, size = 10.6 },
	barrier = { id = 104429783297626, size = 8 },
	pedestal = { id = 79691403706739, size = 5.2 },
	beacon = { id = 96392890221937, size = 4.6 },
	crate = { id = 100195408195421, size = 4.2 },
	tanks = { id = 74526032869472, size = 7.2 },
	console = { id = 133991495378011, size = 5.2 },
	barrel = { id = 112426599316493, size = 3.4 },
	generator = { id = 118304160168757, size = 8.9 },
	container = { id = 123795263103444, size = 16.2 },
	egg_moss = { id = 97796470715492, size = 3.0 },
	egg_ember = { id = 82364702322220, size = 3.0 },
	egg_frost = { id = 136978969120224, size = 3.0 },
	egg_void = { id = 91906721789566, size = 3.0 },
	egg_crystal = { id = 116587661740143, size = 3.0 },
	egg_star = { id = 96193456515296, size = 3.0 },
	pet_moss = { id = 98707354039370, size = 2.6 },
	pet_ember = { id = 80738169071232, size = 2.6 },
	pet_frost = { id = 95636727135597, size = 2.6 },
	pet_void = { id = 105069815815661, size = 2.6 },
	pet_crystal = { id = 83231765108964, size = 2.6 },
	pet_star = { id = 87964648658522, size = 2.6 },
}

local templates: { [string]: Model } = {}

local function report(message: string)
	warn(message)
	local state = ReplicatedStorage:FindFirstChild("GameState")
	if state then
		state:SetAttribute("LastError", message)
	end
end

local function paint(mesh: MeshPart)
	local name = mesh.Name
	local hex = string.match(name, "_(%x%x%x%x%x%x)")
	if hex then
		mesh.Color = Color3.fromHex(hex)
	end
	if string.find(name, "_Neon") then
		mesh.Material = Enum.Material.Neon
	elseif string.find(name, "_Metal") then
		mesh.Material = Enum.Material.Metal
	else
		mesh.Material = Enum.Material.SmoothPlastic
	end
	if string.find(name, "_Shiny") then
		mesh.Reflectance = 0.2
	end
end

-- Returns the template for a model (loads it on first use; yields).
function Models.get(name: string): Model?
	if templates[name] then
		return templates[name]
	end
	local asset = ASSETS[name]
	local ok, result = pcall(function()
		return InsertService:LoadAsset(asset.id)
	end)
	if not ok then
		report("Model '" .. name .. "' failed to load: " .. tostring(result))
		return nil
	end
	local model = Instance.new("Model")
	model.Name = name
	local count = 0
	for _, d in (result :: Instance):GetDescendants() do
		if d:IsA("MeshPart") then
			count += 1
			paint(d)
			d.Anchored = true
			d.CanCollide = false
			d.CanQuery = false
			d.CastShadow = false
			d.Parent = model
		end
	end
	if count == 0 then
		report("Model '" .. name .. "' has no meshes")
		return nil
	end
	local _, size = model:GetBoundingBox()
	model:ScaleTo(asset.size / math.max(size.X, size.Y, size.Z))
	-- pivot at the bottom centre, so a model is placed by where it stands
	local boxCFrame, boxSize = model:GetBoundingBox()
	model.WorldPivot = CFrame.new(boxCFrame.Position - Vector3.new(0, boxSize.Y / 2, 0))
	templates[name] = model
	return model
end

-- Places a copy standing at `cframe`. With `solid`, adds an invisible box to bump into.
-- `tint` recolors the parts named Tint_*.
function Models.place(name: string, cframe: CFrame, parent: Instance, solid: boolean?, tint: Color3?): Model?
	local template = Models.get(name)
	if not template then
		return nil
	end
	local model = template:Clone()
	model:PivotTo(cframe)
	if tint then
		for _, mesh in model:GetChildren() do
			if mesh:IsA("BasePart") and string.sub(mesh.Name, 1, 5) == "Tint_" then
				mesh.Color = tint
			end
		end
	end
	if solid then
		local boxCFrame, boxSize = model:GetBoundingBox()
		local collider = Instance.new("Part")
		collider.Name = "Collider"
		collider.Anchored = true
		collider.Transparency = 1
		collider.Size = boxSize
		collider.CFrame = boxCFrame
		collider.Parent = model
	end
	model.Parent = parent
	return model
end

return Models
