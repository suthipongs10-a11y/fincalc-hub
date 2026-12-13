-- SALVAGE ZERO HUD: built for phones first (big touch buttons), works on PC too.
local LocalizationService = game:GetService("LocalizationService")
local LogService = game:GetService("LogService")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local UserInputService = game:GetService("UserInputService")

local Config = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("Config"))
local Pets = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("Pets"))
local state = ReplicatedStorage:WaitForChild("GameState")
local remotes = ReplicatedStorage:WaitForChild("Remotes")
local actionRemote = remotes:WaitForChild("Action") :: RemoteEvent
local toastRemote = remotes:WaitForChild("Toast") :: RemoteEvent

local player = Players.LocalPlayer

local gui = Instance.new("ScreenGui")
gui.Name = "Hud"
gui.ResetOnSpawn = false
gui.IgnoreGuiInset = false
gui.Parent = player:WaitForChild("PlayerGui")

local function label(props: { [string]: any }): TextLabel
	local l = Instance.new("TextLabel")
	l.BackgroundTransparency = 1
	l.Font = Enum.Font.GothamBold
	l.TextColor3 = Color3.new(1, 1, 1)
	l.TextStrokeTransparency = 0.4
	l.TextScaled = true
	for k, v in props do
		(l :: any)[k] = v
	end
	l.Parent = props.Parent or gui
	return l
end

local function corner(parent: Instance, radius: number)
	local c = Instance.new("UICorner")
	c.CornerRadius = UDim.new(0, radius)
	c.Parent = parent
end

-- Top: day and clock.
local top = Instance.new("Frame")
top.AnchorPoint = Vector2.new(0.5, 0)
top.Position = UDim2.new(0.5, 0, 0, 6)
top.Size = UDim2.fromOffset(250, 40)
top.BackgroundColor3 = Color3.fromRGB(15, 18, 26)
top.BackgroundTransparency = 0.3
top.Parent = gui
corner(top, 10)
local dayLabel = label({ Parent = top, Size = UDim2.new(1, -16, 1, -8), Position = UDim2.fromOffset(8, 4) })

-- Left: oxygen, hunger, team stock, ship.
local panel = Instance.new("Frame")
panel.Position = UDim2.new(0, 10, 0, 56)
panel.Size = UDim2.fromOffset(190, 128)
panel.BackgroundColor3 = Color3.fromRGB(15, 18, 26)
panel.BackgroundTransparency = 0.3
panel.Parent = gui
corner(panel, 10)

local function bar(y: number, name: string, color: Color3): (Frame, TextLabel)
	local back = Instance.new("Frame")
	back.Position = UDim2.fromOffset(8, y)
	back.Size = UDim2.new(1, -16, 0, 22)
	back.BackgroundColor3 = Color3.fromRGB(45, 50, 62)
	back.Parent = panel
	corner(back, 6)
	local fill = Instance.new("Frame")
	fill.Size = UDim2.fromScale(1, 1)
	fill.BackgroundColor3 = color
	fill.Parent = back
	corner(fill, 6)
	local text =
		label({ Parent = back, Size = UDim2.new(1, -10, 1, -4), Position = UDim2.fromOffset(5, 2), Text = name })
	text.TextXAlignment = Enum.TextXAlignment.Left
	text.ZIndex = 2
	return fill, text
end

local oxygenFill, oxygenText = bar(8, "O2", Color3.fromRGB(60, 170, 255))
local hungerFill, hungerText = bar(36, "FOOD", Color3.fromRGB(240, 150, 50))
local stockLabel = label({ Parent = panel, Position = UDim2.fromOffset(8, 64), Size = UDim2.new(1, -16, 0, 26) })
stockLabel.TextXAlignment = Enum.TextXAlignment.Left
local shipLabel = label({ Parent = panel, Position = UDim2.fromOffset(8, 94), Size = UDim2.new(1, -16, 0, 26) })
shipLabel.TextXAlignment = Enum.TextXAlignment.Left
shipLabel.TextColor3 = Color3.fromRGB(110, 255, 140)

-- Right: action buttons, placed above the mobile jump button.
local function button(
	text: string,
	color: Color3,
	size: number,
	offsetX: number,
	offsetY: number,
	action: string
): TextButton
	local b = Instance.new("TextButton")
	b.AnchorPoint = Vector2.new(1, 1)
	b.Position = UDim2.new(1, offsetX, 1, offsetY)
	b.Size = UDim2.fromOffset(size, size)
	b.BackgroundColor3 = color
	b.BackgroundTransparency = 0.15
	b.Font = Enum.Font.GothamBold
	b.TextColor3 = Color3.new(1, 1, 1)
	b.TextScaled = true
	b.Text = text
	b.Parent = gui
	corner(b, size / 2)
	local pad = Instance.new("UIPadding")
	pad.PaddingLeft = UDim.new(0, 10)
	pad.PaddingRight = UDim.new(0, 10)
	pad.Parent = b
	b.Activated:Connect(function()
		actionRemote:FireServer(action)
	end)
	return b
end

button("HIT", Color3.fromRGB(220, 60, 70), 84, -24, -150, "Attack")
local eatButton = button("EAT", Color3.fromRGB(240, 150, 50), 62, -122, -150, "Eat")
local oxygenButton = button("O2", Color3.fromRGB(60, 170, 255), 62, -122, -222, "Oxygen")

UserInputService.InputBegan:Connect(function(input, processed)
	if processed then
		return
	end
	if input.KeyCode == Enum.KeyCode.F then
		actionRemote:FireServer("Attack")
	elseif input.KeyCode == Enum.KeyCode.E then
		actionRemote:FireServer("Eat")
	elseif input.KeyCode == Enum.KeyCode.Q then
		actionRemote:FireServer("Oxygen")
	end
end)

-- Pet collection: a button under the status panel opens a 3 x 2 grid of cards.
local petsButton = Instance.new("TextButton")
petsButton.Position = UDim2.new(0, 10, 0, 190)
petsButton.Size = UDim2.fromOffset(190, 38)
petsButton.BackgroundColor3 = Color3.fromRGB(150, 60, 170)
petsButton.BackgroundTransparency = 0.1
petsButton.Font = Enum.Font.GothamBold
petsButton.TextColor3 = Color3.new(1, 1, 1)
petsButton.TextScaled = true
petsButton.Text = "PETS 0/6"
petsButton.Parent = gui
corner(petsButton, 10)
do
	local pad = Instance.new("UIPadding")
	pad.PaddingTop = UDim.new(0, 7)
	pad.PaddingBottom = UDim.new(0, 7)
	pad.Parent = petsButton
end

local petsPanel = Instance.new("Frame")
petsPanel.AnchorPoint = Vector2.new(0.5, 0.5)
petsPanel.Position = UDim2.fromScale(0.5, 0.52)
petsPanel.Size = UDim2.new(0.62, 0, 0.78, 0)
petsPanel.BackgroundColor3 = Color3.fromRGB(18, 20, 30)
petsPanel.BackgroundTransparency = 0.05
petsPanel.Visible = false
petsPanel.ZIndex = 5
petsPanel.Parent = gui
corner(petsPanel, 14)
label({
	Parent = petsPanel,
	Size = UDim2.new(1, -70, 0.12, 0),
	Position = UDim2.fromOffset(14, 6),
	Text = "ALIEN PETS",
	ZIndex = 6,
	TextXAlignment = Enum.TextXAlignment.Left,
})
local closeButton = Instance.new("TextButton")
closeButton.AnchorPoint = Vector2.new(1, 0)
closeButton.Position = UDim2.new(1, -8, 0, 8)
closeButton.Size = UDim2.fromOffset(40, 40)
closeButton.BackgroundColor3 = Color3.fromRGB(200, 60, 70)
closeButton.Font = Enum.Font.GothamBold
closeButton.TextColor3 = Color3.new(1, 1, 1)
closeButton.TextScaled = true
closeButton.Text = "X"
closeButton.ZIndex = 6
closeButton.Parent = petsPanel
corner(closeButton, 20)

local grid = Instance.new("Frame")
grid.Position = UDim2.new(0, 12, 0.16, 0)
grid.Size = UDim2.new(1, -24, 0.82, -8)
grid.BackgroundTransparency = 1
grid.ZIndex = 6
grid.Parent = petsPanel
local layout = Instance.new("UIGridLayout")
layout.CellSize = UDim2.new(1 / 3, -8, 0.5, -8)
layout.CellPadding = UDim2.fromOffset(10, 10)
layout.SortOrder = Enum.SortOrder.LayoutOrder
layout.Parent = grid

local petCards: { [string]: { card: TextButton, name: TextLabel, detail: TextLabel, status: TextLabel } } = {}
for index, id in Pets.order do
	local info = Pets.info[id]
	local card = Instance.new("TextButton")
	card.LayoutOrder = index
	card.AutoButtonColor = false
	card.Text = ""
	card.BackgroundColor3 = Color3.fromRGB(34, 38, 52)
	card.ZIndex = 6
	card.Parent = grid
	corner(card, 10)
	local stroke = Instance.new("UIStroke")
	stroke.Thickness = 2
	stroke.Color = Pets.rarityColor[info.rarity]
	stroke.Parent = card
	local name =
		label({ Parent = card, Position = UDim2.fromScale(0.05, 0.05), Size = UDim2.fromScale(0.9, 0.24), ZIndex = 7 })
	label({
		Parent = card,
		Position = UDim2.fromScale(0.05, 0.3),
		Size = UDim2.fromScale(0.9, 0.15),
		ZIndex = 7,
		Text = info.rarity,
		TextColor3 = Pets.rarityColor[info.rarity],
	})
	local detail = label({
		Parent = card,
		Position = UDim2.fromScale(0.05, 0.47),
		Size = UDim2.fromScale(0.9, 0.26),
		ZIndex = 7,
		TextColor3 = Color3.fromRGB(200, 208, 220),
	})
	local status =
		label({ Parent = card, Position = UDim2.fromScale(0.05, 0.76), Size = UDim2.fromScale(0.9, 0.19), ZIndex = 7 })
	petCards[id] = { card = card, name = name, detail = detail, status = status }
	card.Activated:Connect(function()
		actionRemote:FireServer("EquipPet", id)
	end)
end

-- Trader shop: opened by the prompt at the stall.
local shopPanel = Instance.new("Frame")
shopPanel.AnchorPoint = Vector2.new(0.5, 0.5)
shopPanel.Position = UDim2.fromScale(0.5, 0.52)
shopPanel.Size = UDim2.new(0.5, 0, 0.74, 0)
shopPanel.BackgroundColor3 = Color3.fromRGB(18, 20, 30)
shopPanel.BackgroundTransparency = 0.05
shopPanel.Visible = false
shopPanel.ZIndex = 5
shopPanel.Parent = gui
corner(shopPanel, 14)
label({
	Parent = shopPanel,
	Size = UDim2.new(1, -70, 0.14, 0),
	Position = UDim2.fromOffset(14, 6),
	Text = "TRADER",
	ZIndex = 6,
	TextXAlignment = Enum.TextXAlignment.Left,
})
local shopClose = Instance.new("TextButton")
shopClose.AnchorPoint = Vector2.new(1, 0)
shopClose.Position = UDim2.new(1, -8, 0, 8)
shopClose.Size = UDim2.fromOffset(40, 40)
shopClose.BackgroundColor3 = Color3.fromRGB(200, 60, 70)
shopClose.Font = Enum.Font.GothamBold
shopClose.TextColor3 = Color3.new(1, 1, 1)
shopClose.TextScaled = true
shopClose.Text = "X"
shopClose.ZIndex = 6
shopClose.Parent = shopPanel
corner(shopClose, 20)
local shopButtons: { TextButton } = {}
for index, item in Config.SHOP do
	local b = Instance.new("TextButton")
	b.Position = UDim2.new(0.05, 0, 0.17 + (index - 1) * 0.163, 0)
	b.Size = UDim2.new(0.9, 0, 0.143, 0)
	shopButtons[index] = b
	b.BackgroundColor3 = Color3.fromRGB(126, 64, 160)
	b.Font = Enum.Font.GothamBold
	b.TextColor3 = Color3.new(1, 1, 1)
	b.TextScaled = true
	b.Text = item.name .. "   -   " .. item.cost .. " scrap"
	b.ZIndex = 6
	b.Parent = shopPanel
	corner(b, 10)
	local pad = Instance.new("UIPadding")
	pad.PaddingTop = UDim.new(0, 5)
	pad.PaddingBottom = UDim.new(0, 5)
	pad.PaddingLeft = UDim.new(0, 10)
	pad.PaddingRight = UDim.new(0, 10)
	pad.Parent = b
	b.Activated:Connect(function()
		actionRemote:FireServer("Buy", item.id)
	end)
end
shopClose.Activated:Connect(function()
	shopPanel.Visible = false
end)
local shopRemote = remotes:WaitForChild("Shop") :: RemoteEvent
shopRemote.OnClientEvent:Connect(function()
	petsPanel.Visible = false
	shopPanel.Visible = true
end)

petsButton.Activated:Connect(function()
	shopPanel.Visible = false
	petsPanel.Visible = not petsPanel.Visible
end)
closeButton.Activated:Connect(function()
	petsPanel.Visible = false
end)

local function refreshPets()
	local owned = {}
	local count = 0
	for id in string.gmatch(player:GetAttribute("Pets") or "", "[^,]+") do
		owned[id] = true
		count += 1
	end
	local equipped = player:GetAttribute("Pet") or ""
	petsButton.Text = "PETS " .. count .. "/" .. #Pets.order
	for id, ui in petCards do
		local info = Pets.info[id]
		if owned[id] then
			ui.name.Text = info.name
			ui.detail.Text = info.perk
			ui.card.BackgroundColor3 = info.color:Lerp(Color3.fromRGB(20, 22, 30), 0.55)
			if equipped == id then
				ui.status.Text = "EQUIPPED"
				ui.status.TextColor3 = Color3.fromRGB(110, 255, 140)
			else
				ui.status.Text = "TAP TO EQUIP"
				ui.status.TextColor3 = Color3.new(1, 1, 1)
			end
		else
			ui.name.Text = "???"
			ui.detail.Text = "Hatch a " .. info.egg
			ui.card.BackgroundColor3 = Color3.fromRGB(34, 38, 52)
			ui.status.Text = "LOCKED"
			ui.status.TextColor3 = Color3.fromRGB(150, 160, 175)
		end
	end
end

-- How to play: a button under PETS opens the guide; it is also shown on joining.
-- Thai for players whose Roblox language is Thai, with a button to switch.
local thai = string.sub(LocalizationService.RobloxLocaleId, 1, 2) == "th"
local HELP = {
	th = table.concat({
		"เป้าหมาย: ซ่อมยานให้ถึง 100% แล้วกด LAUNCH ก่อนหมดวันที่ 30",
		"1. กลางวัน: ออกประตูไป Cargo Bay เดินชิดกล่องสีส้มแล้วแตะปุ่ม Open ได้ scrap อาหาร และถัง O2",
		"2. SHIP ไม่ขึ้นเอง: กลับฐาน เดินไปที่ยาน แตะ Repair (10 scrap = 1%)",
		"3. O2 ลดเมื่ออยู่นอกฐาน กลับฐานเพื่อเติม หรือกดปุ่ม O2 เพื่อใช้ถัง",
		"4. FOOD ลดตลอดเวลา กดปุ่ม EAT เพื่อกิน",
		"5. กลางคืน: เอเลี่ยนบุก เข้าใกล้แล้วกด HIT ฆ่าได้ scrap",
		"6. ไข่ในโกดัง: กดเก็บ ไข่จะไปตู้ฟักในฐาน รอดครบคืนจะฟักเป็นสัตว์เลี้ยง (ปุ่ม PETS)",
		"7. ซุ้มสีม่วงในฐาน: ใช้ scrap ซื้ออาหาร ถัง O2 และยา",
	}, "\n"),
	en = table.concat({
		"GOAL: repair the ship to 100% and press LAUNCH before day 30 ends",
		"1. Day: go through the door to the Cargo Bay and open orange crates for scrap, food and O2",
		"2. SHIP does not rise by itself: back in the base, walk to the ship and tap Repair (10 scrap = 1%)",
		"3. O2 drains outside the base. Return to refill, or press O2 to use a canister",
		"4. FOOD always drains. Press EAT",
		"5. Night: aliens attack. Get close and press HIT. Kills give scrap",
		"6. Eggs in the Cargo Bay: take one and it goes to the incubator. Survive the nights to hatch a pet (PETS)",
		"7. Purple stall in the base: spend scrap on food, O2 and medkits",
	}, "\n"),
}
local helpButton = Instance.new("TextButton")
helpButton.Position = UDim2.new(0, 10, 0, 234)
helpButton.Size = UDim2.fromOffset(190, 34)
helpButton.BackgroundColor3 = Color3.fromRGB(40, 120, 150)
helpButton.BackgroundTransparency = 0.1
helpButton.Font = Enum.Font.GothamBold
helpButton.TextColor3 = Color3.new(1, 1, 1)
helpButton.TextScaled = true
helpButton.Parent = gui
corner(helpButton, 10)
do
	local pad = Instance.new("UIPadding")
	pad.PaddingTop = UDim.new(0, 7)
	pad.PaddingBottom = UDim.new(0, 7)
	pad.Parent = helpButton
end

local helpPanel = Instance.new("Frame")
helpPanel.AnchorPoint = Vector2.new(0.5, 0.5)
helpPanel.Position = UDim2.fromScale(0.5, 0.52)
helpPanel.Size = UDim2.new(0.72, 0, 0.84, 0)
helpPanel.BackgroundColor3 = Color3.fromRGB(18, 20, 30)
helpPanel.BackgroundTransparency = 0.03
helpPanel.ZIndex = 8
helpPanel.Parent = gui
corner(helpPanel, 14)
local helpTitle = label({
	Parent = helpPanel,
	Size = UDim2.new(1, -150, 0.12, 0),
	Position = UDim2.fromOffset(14, 6),
	ZIndex = 9,
	TextXAlignment = Enum.TextXAlignment.Left,
	TextColor3 = Color3.fromRGB(255, 200, 90),
})
local helpText = label({
	Parent = helpPanel,
	Position = UDim2.new(0, 16, 0.16, 0),
	Size = UDim2.new(1, -32, 0.82, -8),
	ZIndex = 9,
	TextWrapped = true,
	TextXAlignment = Enum.TextXAlignment.Left,
	TextYAlignment = Enum.TextYAlignment.Top,
	Font = Enum.Font.GothamMedium,
})
local function smallButton(text: string, offsetX: number, color: Color3): TextButton
	local b = Instance.new("TextButton")
	b.AnchorPoint = Vector2.new(1, 0)
	b.Position = UDim2.new(1, offsetX, 0, 8)
	b.Size = UDim2.fromOffset(if #text > 1 then 64 else 40, 40)
	b.BackgroundColor3 = color
	b.Font = Enum.Font.GothamBold
	b.TextColor3 = Color3.new(1, 1, 1)
	b.TextScaled = true
	b.Text = text
	b.ZIndex = 9
	b.Parent = helpPanel
	corner(b, 12)
	return b
end
local helpClose = smallButton("X", -8, Color3.fromRGB(200, 60, 70))
local helpLanguage = smallButton("EN", -56, Color3.fromRGB(70, 90, 130))
local function refreshHelp()
	helpButton.Text = if thai then "วิธีเล่น" else "HOW TO PLAY"
	helpTitle.Text = if thai then "วิธีเล่น" else "HOW TO PLAY"
	helpText.Text = if thai then HELP.th else HELP.en
	helpLanguage.Text = if thai then "EN" else "TH"
end
refreshHelp()
helpButton.Activated:Connect(function()
	shopPanel.Visible = false
	petsPanel.Visible = false
	helpPanel.Visible = not helpPanel.Visible
end)
helpClose.Activated:Connect(function()
	helpPanel.Visible = false
end)
shopRemote.OnClientEvent:Connect(function()
	helpPanel.Visible = false
end)
helpLanguage.Activated:Connect(function()
	thai = not thai
	refreshHelp()
end)

-- Boss health bar, shown while a boss is alive.
local bossBack = Instance.new("Frame")
bossBack.AnchorPoint = Vector2.new(0.5, 0)
bossBack.Position = UDim2.new(0.5, 0, 0, 100)
bossBack.Size = UDim2.new(0.4, 0, 0, 18)
bossBack.BackgroundColor3 = Color3.fromRGB(45, 30, 30)
bossBack.Visible = false
bossBack.Parent = gui
corner(bossBack, 6)
local bossFill = Instance.new("Frame")
bossFill.Size = UDim2.fromScale(1, 1)
bossFill.BackgroundColor3 = Color3.fromRGB(255, 170, 40)
bossFill.Parent = bossBack
corner(bossFill, 6)
label({ Parent = bossBack, Size = UDim2.new(1, 0, 1, -2), Text = "BOSS", ZIndex = 2 })

-- What to do right now, under the clock.
local objective = label({
	AnchorPoint = Vector2.new(0.5, 0),
	Position = UDim2.new(0.5, 0, 0, 50),
	Size = UDim2.new(0.5, 0, 0, 20),
	Text = "",
	TextColor3 = Color3.fromRGB(150, 235, 255),
})

-- Toast messages.
local toast = label({
	AnchorPoint = Vector2.new(0.5, 0),
	Position = UDim2.new(0.5, 0, 0, 74),
	Size = UDim2.new(0.7, 0, 0, 34),
	Text = "",
	TextColor3 = Color3.fromRGB(255, 235, 140),
})
local toastId = 0
toastRemote.OnClientEvent:Connect(function(text: string)
	toastId += 1
	local id = toastId
	toast.Text = text
	task.delay(3.5, function()
		if toastId == id then
			toast.Text = ""
		end
	end)
end)

-- End screen.
local outcome = label({
	AnchorPoint = Vector2.new(0.5, 0.5),
	Position = UDim2.fromScale(0.5, 0.4),
	Size = UDim2.new(0.8, 0, 0, 90),
	Text = "",
	Visible = false,
})

-- Build number (development aid: tells which upload this server is running).
label({
	AnchorPoint = Vector2.new(1, 1),
	Position = UDim2.new(1, -8, 1, -4),
	Size = UDim2.new(0, 60, 0, 14),
	Text = "build " .. Config.BUILD,
	TextColor3 = Color3.fromRGB(190, 200, 215),
	TextTransparency = 0.3,
	TextScaled = false,
	TextSize = 11,
})

-- Error overlay (development aid: visible on a phone without the console).
local errorLabel = label({
	AnchorPoint = Vector2.new(0, 1),
	Position = UDim2.new(0, 10, 1, -10),
	Size = UDim2.new(0.5, 0, 0, 44),
	Text = "",
	TextColor3 = Color3.fromRGB(255, 110, 110),
	TextScaled = false,
	TextSize = 11,
	TextWrapped = true,
	Font = Enum.Font.Code,
})
errorLabel.TextXAlignment = Enum.TextXAlignment.Left
errorLabel.TextYAlignment = Enum.TextYAlignment.Bottom
local clientError = ""
LogService.MessageOut:Connect(function(message, messageType)
	if messageType == Enum.MessageType.MessageError and not string.find(message, "sound", 1, true) then
		clientError = string.sub(message, 1, 300)
	end
end)

local function clock(seconds: number): string
	return string.format("%d:%02d", seconds // 60, seconds % 60)
end

while true do
	local phase = state:GetAttribute("Phase")
	local night = phase == "Night"
	dayLabel.Text = string.format(
		"DAY %d/%d  %s  %s",
		state:GetAttribute("Day"),
		Config.TOTAL_DAYS,
		if night then "NIGHT" else "DAY",
		clock(state:GetAttribute("TimeLeft"))
	)
	dayLabel.TextColor3 = if night then Color3.fromRGB(255, 120, 120) else Color3.fromRGB(255, 255, 255)

	local oxygen = player:GetAttribute("Oxygen") or 100
	local hunger = player:GetAttribute("Hunger") or 100
	oxygenFill.Size = UDim2.fromScale(oxygen / 100, 1)
	hungerFill.Size = UDim2.fromScale(hunger / 100, 1)
	oxygenText.Text = "O2 " .. math.floor(oxygen)
	hungerText.Text = "FOOD " .. math.floor(hunger)

	local food = state:GetAttribute("Food")
	local canisters = state:GetAttribute("Canisters")
	stockLabel.Text = string.format("SCRAP %d", state:GetAttribute("Scrap"))
	shipLabel.Text = string.format("SHIP %d%%", state:GetAttribute("Ship"))
	eatButton.Text = "EAT\n" .. food
	oxygenButton.Text = "O2\n" .. canisters

	refreshPets()

	for index, item in Config.SHOP do
		local level = if item.level then state:GetAttribute(item.level) or 0 else 0
		shopButtons[index].Text = if item.max and level >= item.max
			then item.name .. "   -   MAX"
			else item.name .. "   -   " .. item.cost * (level + 1) .. " scrap"
	end

	local bossMax = state:GetAttribute("BossMax") or 0
	bossBack.Visible = bossMax > 0
	if bossMax > 0 then
		bossFill.Size = UDim2.fromScale(math.clamp((state:GetAttribute("BossHealth") or 0) / bossMax, 0, 1), 1)
	end

	if state:GetAttribute("Outcome") ~= "" then
		objective.Text = ""
	elseif state:GetAttribute("Leak") then
		objective.Text = if thai
			then "ออกซิเจนรั่ว: หาช่องสีแดงที่ผนังด้านใต้ของฐานแล้วกด Seal"
			else "OXYGEN LEAK: find the red vent on the base's south wall and Seal it"
	elseif night then
		objective.Text = if thai
			then "กลางคืน: เข้าใกล้เอเลี่ยนแล้วกด HIT"
			else "NIGHT: get close to the aliens and press HIT"
	elseif state:GetAttribute("Ship") >= 100 then
		objective.Text = if thai
			then "ยานพร้อมแล้ว: ไปที่ยานแล้วกด LAUNCH"
			else "SHIP READY: go to the ship and LAUNCH"
	elseif state:GetAttribute("Scrap") >= Config.REPAIR_COST then
		objective.Text = if thai
			then "มี scrap พอแล้ว: กลับฐานไปซ่อมยาน"
			else "You have scrap: go back to the base and repair the ship"
	else
		objective.Text = if thai
			then "ไป Cargo Bay เปิดกล่องสีส้มเพื่อหา scrap"
			else "Go to the Cargo Bay and open orange crates for scrap"
	end

	local result = state:GetAttribute("Outcome")
	outcome.Visible = result ~= ""
	if result == "WIN" then
		outcome.Text = "YOU ESCAPED!"
		outcome.TextColor3 = Color3.fromRGB(110, 255, 140)
	elseif result == "LOSE" then
		outcome.Text = "THE STATION IS LOST"
		outcome.TextColor3 = Color3.fromRGB(255, 110, 110)
	end

	local serverError = state:GetAttribute("LastError")
	errorLabel.Text = if clientError ~= ""
		then "CLIENT: " .. clientError
		elseif serverError ~= "" then "SERVER: " .. serverError
		else ""

	task.wait(0.2)
end
