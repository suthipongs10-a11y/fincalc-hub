-- Loads the 3D models made by art/models.py (uploaded as Roblox Model assets)
-- and places copies in the world. Part names carry their look:
--   <Label>_<RRGGBB>[_Neon|_Metal|_Shiny]
local InsertService = game:GetService("InsertService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Models = {}

-- size = longest side in studs
local ASSETS = {
	ship = { id = 111459817072604, size = 34 },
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
function Models.place(name: string, cframe: CFrame, parent: Instance, solid: boolean?): Model?
	local template = Models.get(name)
	if not template then
		return nil
	end
	local model = template:Clone()
	model:PivotTo(cframe)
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
