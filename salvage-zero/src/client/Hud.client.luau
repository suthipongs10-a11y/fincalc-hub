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
	Size = UDim2.new(1, -70, 0.1, 0),
	Position = UDim2.fromOffset(14, 6),
	Text = "ALIEN PETS",
	ZIndex = 6,
	TextXAlignment = Enum.TextXAlignment.Left,
})
-- collection goals on their own line under the title: what 3 kinds and all kinds give
local petsBonus = label({
	Parent = petsPanel,
	Size = UDim2.new(1, -28, 0.055, 0),
	Position = UDim2.new(0, 14, 0.115, 0),
	ZIndex = 6,
	TextXAlignment = Enum.TextXAlignment.Left,
	TextColor3 = Color3.fromRGB(200, 208, 220),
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
grid.Position = UDim2.new(0, 12, 0.185, 0)
grid.Size = UDim2.new(1, -24, 0.795, -8)
grid.BackgroundTransparency = 1
grid.ZIndex = 6
grid.Parent = petsPanel
local layout = Instance.new("UIGridLayout")
layout.CellSize = UDim2.new(1 / 3, -8, 0.5, -8)
layout.CellPadding = UDim2.fromOffset(10, 10)
layout.SortOrder = Enum.SortOrder.LayoutOrder
layout.Parent = grid

local petCards: {
	[string]: { card: TextButton, name: TextLabel, rarity: TextLabel, detail: TextLabel, status: TextLabel },
} =
	{}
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
	local rarity = label({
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
	petCards[id] = { card = card, name = name, rarity = rarity, detail = detail, status = status }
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
	local copies = {}
	for id, n in string.gmatch(player:GetAttribute("PetCopies") or "", "(%w+):(%d+)") do
		copies[id] = tonumber(n)
	end
	local equipped = player:GetAttribute("Pet") or ""
	petsButton.Text = "PETS " .. count .. "/" .. #Pets.order
	local function goal(need: number, text: string): string
		return (if count >= need then "[DONE] " else "[" .. count .. "/" .. need .. "] ") .. text
	end
	petsBonus.Text = goal(Config.COLLECTION_HEALTH_KINDS, "+" .. Config.COLLECTION_HEALTH .. " max health")
		.. "    "
		.. goal(#Pets.order, "zaps twice as fast")
	for id, ui in petCards do
		local info = Pets.info[id]
		if owned[id] then
			local have = copies[id] or 1
			local level = math.max(1, Pets.level(have))
			local nextAt = Pets.nextAt(have)
			ui.name.Text = info.name .. "  Lv " .. level
			ui.rarity.Text = info.rarity
				.. (if nextAt then "  " .. have .. "/" .. nextAt .. " to Lv " .. (level + 1) else "  MAX")
			ui.detail.Text = info.perk
				.. " + zaps aliens ("
				.. math.floor((Config.PET_DAMAGE[info.rarity] or 0) * Pets.LEVEL_DAMAGE[level])
				.. ")"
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
			ui.rarity.Text = info.rarity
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
		string.format(
			"เป้าหมาย: ซ่อมยานให้ถึง 100%% กด LAUNCH แล้วป้องกันยาน %d วินาทีจนบินออก ภายใน %d วัน",
			Config.LAUNCH_TIME,
			Config.TOTAL_DAYS
		),
		"1. กลางวัน: ไป Cargo Bay เปิดกล่องสีส้มเพื่อเก็บ scrap",
		"2. ทุกวันมีเหตุการณ์ (ดูป้ายสีเหลือง): ฝนอุกกาบาต หุ่นยามคลั่ง ผู้รอดชีวิต เสบียงตก ออกซิเจนรั่ว ไข่เต็มโกดัง ยานพ่อค้า ห้องลับ",
		string.format(
			"3. กลับฐาน แตะยานเพื่อ Repair (%d scrap = %d%%) ถึง 100%% กด LAUNCH",
			Config.REPAIR_COST,
			Config.REPAIR_STEP
		),
		"4. O2 ลดเร็วนอกฐาน กลับฐานหรือกด O2 / FOOD ลดตลอด กด EAT ซื้อเพิ่มได้ที่ซุ้มสีม่วง",
		string.format(
			"5. กลางคืน: เอเลี่ยนโผล่รอบตัวเป็นระลอก กด HIT สู้ บอสมาคืนที่ %d และ %d",
			Config.BOSS_EVERY,
			Config.BOSS_EVERY * 2
		),
		string.format(
			"6. เลือดฟื้นเฉพาะในฐานตอนกลางวัน (หรือซื้อยา) ถ้าล้ม เพื่อนชุบได้ที่ลำแสงเขียว ไม่งั้นเสีย 1 ชีวิตทีมและ scrap %d%% ชีวิตหมดแล้วล้มทั้งทีม = แพ้",
			math.floor(Config.DEATH_SCRAP_FRACTION * 100)
		),
		"7. ไข่ฟักเป็นสัตว์เลี้ยงที่ช่วยยิงเอเลี่ยน ฟักชนิดเดิมซ้ำ = เลเวลขึ้น อัปเกรดดาบและเกราะได้ที่ซุ้มสีม่วง",
		string.format(
			"8. ประตูผนังตะวันออกของโกดัง: จ่าย %d scrap เปิดห้องพยาบาล มีจุดรักษาฟรี ตู้โคลนเพิ่มชีวิตทีม และกล่องยา",
			Config.MEDBAY_COST
		),
		"9. ป้อมปืน: แตะแท่นวงเหลืองเพื่อสร้างและอัปเกรด (2 จุดในฐาน 1 จุดในโกดัง) / ชั้นวางปืนข้างร้านค้า: ซื้อ Blaster แล้วปุ่ม HIT ยิงไกลได้",
	}, "\n"),
	en = table.concat({
		string.format(
			"GOAL: repair the ship to 100%%, press LAUNCH and defend it for %d s until it takes off - within %d days",
			Config.LAUNCH_TIME,
			Config.TOTAL_DAYS
		),
		"1. Day: go to the Cargo Bay and open orange crates for scrap",
		"2. Something happens every day (yellow banner): meteors, a rogue robot, a survivor, a supply drop, an oxygen leak, an egg rush, a trader ship, a hidden room",
		string.format(
			"3. In the base tap the ship to Repair (%d scrap = %d%%). At 100%% press LAUNCH",
			Config.REPAIR_COST,
			Config.REPAIR_STEP
		),
		"4. O2 drains fast outside the base: go back or press O2. FOOD always drains: press EAT. Buy more at the purple stall",
		string.format(
			"5. Night: aliens crawl out around you in waves. Press HIT. Bosses on nights %d and %d",
			Config.BOSS_EVERY,
			Config.BOSS_EVERY * 2
		),
		string.format(
			"6. Health only heals in the base by day (or with a medkit). Knocked out: a teammate can revive you at the green beam, or it costs 1 team life and %d%% of the scrap. No lives and nobody standing = run lost",
			math.floor(Config.DEATH_SCRAP_FRACTION * 100)
		),
		"7. Eggs hatch into pets that zap aliens for you; hatching the same kind again levels it up. Upgrade blade and armor at the purple stall",
		string.format(
			"8. The door in the Cargo Bay's east wall: pay %d scrap to open the Medical Bay - free healing, a clone vat for team lives, medical crates",
			Config.MEDBAY_COST
		),
		"9. Turrets: tap a yellow-ringed socket to build and upgrade one (2 in the base, 1 in the Cargo Bay). Weapon rack next to the shop: buy the Blaster and HIT shoots far aliens",
	}, "\n"),
}

-- Daily events: banner title and what to do, in both languages.
local EVENT_TEXT = {
	meteors = {
		en = { "METEOR SHOWER", "Dodge the red circles! Collect the glowing chunks for scrap" },
		th = {
			"ฝนอุกกาบาต",
			"หลบวงสีแดง! แล้วเก็บก้อนอุกกาบาตเรืองแสงเพื่อรับ scrap",
		},
	},
	robot = {
		en = { "ROGUE ROBOT", "A security robot went wild in the Cargo Bay. Destroy it with HIT" },
		th = {
			"หุ่นยามคลั่ง",
			"หุ่นยามในโกดังคลั่ง กด HIT ทำลายมันรับ scrap ก้อนโต",
		},
	},
	survivor = {
		en = { "SURVIVOR", "Someone calls for help in the Cargo Bay. Tap Help and lead them to the base" },
		th = {
			"ผู้รอดชีวิตปริศนา",
			"มีคนขอความช่วยเหลือในโกดัง แตะ Help แล้วพาเขากลับฐาน",
		},
	},
	supply = {
		en = { "SUPPLY DROP", "A supply case landed in the Cargo Bay. Open it for " .. Config.SUPPLY_SCRAP .. " scrap" },
		th = {
			"เสบียงตก",
			"กล่องเสบียงตกในโกดัง เปิดรับ "
				.. Config.SUPPLY_SCRAP
				.. " scrap",
		},
	},
	leak = {
		en = { "OXYGEN LEAK", "The base is losing air. Seal the red vent on the south wall" },
		th = {
			"ออกซิเจนรั่ว",
			"ฐานกำลังเสียอากาศ ไปปิดช่องสีแดงที่ผนังด้านใต้",
		},
	},
	trader = {
		en = { "TRADER SHIP", "A trader ship hovers in the hangar: three special offers until nightfall" },
		th = {
			"ยานพ่อค้า",
			"ยานพ่อค้าลอยอยู่ในโรงเก็บยาน มีข้อเสนอพิเศษ 3 อย่างจนถึงค่ำ",
		},
	},
	secret = {
		en = { "STRANGE SIGNAL", "Something hums behind a wall of the Cargo Bay. Find the hidden door" },
		th = {
			"สัญญาณประหลาด",
			"มีเสียงหึ่งหลังผนังโกดัง ลองหาประตูลับดู",
		},
	},
	eggs = {
		en = { "EGG RUSH", "Four eggs in the Cargo Bay today. Take them to the incubator" },
		th = {
			"ไข่เต็มโกดัง",
			"วันนี้มีไข่ 4 ใบในโกดัง เก็บไปตู้ฟัก",
		},
	},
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

-- Crew rank (permanent): a small line under the buttons.
local rankLabel = label({
	Position = UDim2.new(0, 10, 0, 272),
	Size = UDim2.fromOffset(190, 20),
	TextColor3 = Color3.fromRGB(255, 214, 110),
	TextXAlignment = Enum.TextXAlignment.Left,
	Text = "",
})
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

-- Event banner: shown for a few seconds when the day's events start.
local banner = Instance.new("Frame")
banner.AnchorPoint = Vector2.new(0.5, 0)
banner.Position = UDim2.new(0.5, 0, 0, 126)
banner.Size = UDim2.new(1, -430, 0, 74) -- clear of the left panel and the O2 / EAT / HIT buttons
banner.BackgroundColor3 = Color3.fromRGB(255, 196, 40)
banner.BackgroundTransparency = 0.05
banner.Visible = false
banner.ZIndex = 4
banner.Parent = gui
corner(banner, 12)
local bannerTitle = label({
	Parent = banner,
	Position = UDim2.fromOffset(10, 4),
	Size = UDim2.new(1, -20, 0, 34),
	TextColor3 = Color3.fromRGB(30, 20, 10),
	TextStrokeTransparency = 1,
	ZIndex = 5,
})
local bannerText = label({
	Parent = banner,
	Position = UDim2.fromOffset(10, 40),
	Size = UDim2.new(1, -20, 0, 28),
	TextColor3 = Color3.fromRGB(30, 20, 10),
	TextStrokeTransparency = 1,
	Font = Enum.Font.GothamMedium,
	ZIndex = 5,
})
local bannerId = 0
local function showEvents()
	local list = state:GetAttribute("Events") or ""
	if list == "" then
		banner.Visible = false
		return
	end
	local titles, texts = {}, {}
	for id in string.gmatch(list, "[^,]+") do
		local t = EVENT_TEXT[id]
		if t then
			local lang = if thai then t.th else t.en
			table.insert(titles, lang[1])
			table.insert(texts, lang[2])
		end
	end
	bannerTitle.Text = (if thai then "เหตุการณ์: " else "EVENT: ") .. table.concat(titles, " + ")
	bannerText.Text = table.concat(texts, "  /  ")
	banner.Visible = true
	bannerId += 1
	local id = bannerId
	task.delay(7, function()
		if bannerId == id then
			banner.Visible = false
		end
	end)
end
state:GetAttributeChangedSignal("Events"):Connect(showEvents)
task.spawn(showEvents) -- a player who joins in the middle of a day sees today's event too

-- No "Reset Character" in the Roblox menu: a reset would cost the team scrap for a free refill.
task.spawn(function()
	for _ = 1, 20 do
		local ok = pcall(function()
			game:GetService("StarterGui"):SetCore("ResetButtonCallback", false)
		end)
		if ok then
			break
		end
		task.wait(1)
	end
end)

-- What to do right now, under the clock.
local objective = label({
	AnchorPoint = Vector2.new(0.5, 0),
	Position = UDim2.new(0.5, 0, 0, 50),
	Size = UDim2.new(1, -430, 0, 20),
	Text = "",
	TextColor3 = Color3.fromRGB(150, 235, 255),
})

-- Toast messages. The server sends English; a Thai player gets them translated here.
-- Each rule is a Lua pattern and its replacement (%1, %2 = the captured numbers and names).
local TOAST_TH = {
	{
		"^You were knocked out! Back in (%d+) s$",
		"คุณล้ม! กลับฐานใน %1 วินาที",
	},
	{
		"^You were knocked out with no lives left!$",
		"คุณล้ม และชีวิตทีมหมดแล้ว!",
	},
	{
		"^(.+) is down! Revive them at the green beam within (%d+) s$",
		"%1 ล้ม! ไปชุบที่ลำแสงเขียวภายใน %2 วินาที",
	},
	{ "^(.+) revived (.+)$", "%1 ชุบ %2 แล้ว" },
	{
		"^(.+) is back at the base: %-1 life %((%d+) left%), the team dropped (%d+) scrap$",
		"%1 กลับฐาน: เสีย 1 ชีวิต (เหลือ %2) ทีมเสีย %3 scrap",
	},
	{
		"^The whole crew is down and no lives are left$",
		"ล้มทั้งทีมและชีวิตหมด",
	},
	{
		"^Need (%d+) scrap to unlock the Medical Bay$",
		"ต้องมี %1 scrap เพื่อเปิดห้องพยาบาล",
	},
	{
		"^(.+) unlocked the MEDICAL BAY: .+$",
		"%1 เปิดห้องพยาบาลแล้ว: รักษาฟรี ตู้โคลน และกล่องยา",
	},
	{
		"^The med station is recharging: one heal each per day$",
		"จุดรักษากำลังชาร์จ: คนละครั้งต่อวัน",
	},
	{ "^Fully healed$", "เลือดเต็มแล้ว" },
	{
		"^The vat needs a day to grow the next clone$",
		"ตู้โคลนใช้ได้วันละครั้ง",
	},
	{ "^(.+) grew a clone: %+1 team life$", "%1 สร้างโคลน: ชีวิตทีม +1" },
	{
		"^TIP: the door in the Cargo Bay's east wall opens the Medical Bay %((%d+) scrap%)$",
		"แนะนำ: ประตูสุดโกดังฝั่งตะวันออกคือห้องพยาบาล (%1 scrap)",
	},
	{ "^(.+) built a turret$", "%1 สร้างป้อมปืน" },
	{
		"^(.+) upgraded a turret to level (%d+)$",
		"%1 อัปเกรดป้อมปืนเป็นเลเวล %2",
	},
	{
		"^(.+) bought the BLASTER: .+$",
		"%1 ซื้อ BLASTER: ปุ่ม HIT ยิงเอเลี่ยนที่อยู่ไกลได้แล้ว",
	},
	{ "^%+1 O2 canister$", "+1 ถังออกซิเจน" },
	{ "^%+(%d+) Scrap %(meteor chunk%)$", "+%1 Scrap (ก้อนอุกกาบาต)" },
	{
		"^(.+) found a (.+)! Survive (%d+) nights? to hatch it$",
		"%1 เจอ %2! รอดให้ครบ %3 คืนเพื่อฟักไข่",
	},
	{
		"^The incubator is full: egg salvaged for %+(%d+) Scrap$",
		"ตู้ฟักไข่เต็ม: แยกไข่เป็น +%1 Scrap",
	},
	{
		"^(.+) hatched! (.+) joined your collection$",
		"%1 ฟักแล้ว! ได้ %2 เข้าคอลเลกชัน",
	},
	{
		"^(.+) hatched! (.+) %(already owned%): %+(%d+) scrap$",
		"%1 ฟักแล้ว! %2 (มีอยู่แล้ว): +%3 scrap",
	},
	{ "^(.+) hatched! (.+) %(already owned%)$", "%1 ฟักแล้ว! %2 (มีอยู่แล้ว)" },
	{
		"^(.+) hatched! (.+) %(top level%): %+(%d+) scrap$",
		"%1 ฟักแล้ว! %2 เลเวลสูงสุดแล้ว: +%3 Scrap",
	},
	{
		"^(.+) hatched! (.+) %(top level%)$",
		"%1 ฟักแล้ว! %2 เลเวลสูงสุดแล้ว",
	},
	{
		"^(.+) hatched! (.+) grew to level (%d+)$",
		"%1 ฟักแล้ว! %2 ขึ้นเป็นเลเวล %3",
	},
	{
		"^(.+) hatched! (.+): (%d+)/(%d+) copies to level (%d+)$",
		"%1 ฟักแล้ว! %2: สะสม %3/%4 ตัวเพื่อขึ้นเลเวล %5",
	},
	{
		"^(%d+) kinds of pet collected: %+(%d+) max health for good$",
		"สะสมสัตว์เลี้ยงครบ %1 ชนิด: พลังชีวิตสูงสุด +%2 ถาวร",
	},
	{
		"^All (%d+) kinds of pet collected: your pet zaps twice as fast$",
		"สะสมสัตว์เลี้ยงครบ %1 ชนิด: สัตว์เลี้ยงยิงเร็วขึ้น 2 เท่า",
	},
	{
		"^(.+) is leading the survivor home %- get to the base!$",
		"%1 กำลังพาผู้รอดชีวิตกลับ - รีบเข้าฐาน!",
	},
	{
		"^The survivor is safe! %+(%d+) Scrap  %+1 Food  %+1 O2 for the team$",
		"ผู้รอดชีวิตปลอดภัย! ทีมได้ +%1 Scrap  +1 อาหาร  +1 O2",
	},
	{
		"^The survivor was lost in the dark$",
		"ผู้รอดชีวิตหายไปในความมืด",
	},
	{ "^EVENT: .*$", "" }, -- the event banner already says it in Thai
	{ "^The incubator is full$", "ตู้ฟักไข่เต็มแล้ว" },
	{
		"^Crew rank bonus: the team starts with %+(%d+) scrap$",
		"โบนัสแรงก์: ทีมเริ่มรอบด้วย +%1 Scrap",
	},
	{ "^(.+)'s crew rank adds %+(%d+) scrap$", "แรงก์ของ %1 เพิ่ม +%2 Scrap" },
	{
		"^Run over: %+(%d+) XP %(rank (%d+), top rank%)$",
		"จบรอบ: +%1 XP (แรงก์ %2 สูงสุดแล้ว)",
	},
	{ "^Run over: %+(%d+) XP %(rank (%d+), (%d+)/(%d+)%)$", "จบรอบ: +%1 XP (แรงก์ %2, %3/%4)" },
	{
		"^RANK UP! Rank (%d+): your team starts every run with %+(%d+) scrap$",
		"แรงก์ขึ้น! แรงก์ %1: ทีมเริ่มทุกรอบด้วย +%2 Scrap",
	},
	{ "^(.+) bought (.+) from the trader ship$", "%1 ซื้อ %2 จากยานพ่อค้า" },
	{ "^The trader ship has left$", "ยานพ่อค้าออกเดินทางแล้ว" },
	{ "^The ship is already repaired$", "ยานซ่อมครบแล้ว" },
	{ "^(.+) found a hidden room!$", "%1 เจอห้องลับ!" },
	{ "^(.+) opened the hidden cache: (.+)$", "%1 เปิดหีบลับ: %2" },
	{
		"^The rogue robot is down! %+(%d+) Scrap$",
		"ทำลายหุ่นยามคลั่งแล้ว! +%1 Scrap",
	},
	{ "^BOSS DEFEATED! %+(%d+) Scrap$", "ล้มบอสแล้ว! +%1 Scrap" },
	{
		"^(.+) opened the supply drop: %+(%d+) Scrap  %+1 Food$",
		"%1 เปิดกล่องเสบียง: +%2 Scrap  +1 อาหาร",
	},
	{ "^(.+) sealed the oxygen leak$", "%1 ปิดรอยรั่วออกซิเจนแล้ว" },
	{
		"^ENGINES WARMING UP %- defend the ship for (%d+) seconds!$",
		"เครื่องยนต์กำลังอุ่น - ป้องกันยาน %1 วินาที!",
	},
	{
		"^LAUNCH ABORTED.*$",
		"ยกเลิกการบิน - ทั้งทีมล้มหมด กด LAUNCH เพื่อลองใหม่",
	},
	{ "^Need (%d+) scrap$", "ต้องใช้ %1 scrap" },
	{ "^Ship repaired %+(%d+)%%$", "ซ่อมยาน +%1%%" },
	{
		"^(.+) was knocked out! The team dropped (%d+) scrap%. Back in (%d+) s$",
		"%1 ล้มลง! ทีมทำ scrap หล่น %2 กลับมาใน %3 วินาที",
	},
	{
		"^No food left %- buy some at the trader$",
		"อาหารหมด - ซื้อได้ที่ร้านค้าในฐาน",
	},
	{
		"^No O2 canisters left %- buy some at the trader$",
		"ถัง O2 หมด - ซื้อได้ที่ร้านค้าในฐาน",
	},
	{ "^Too far from the trader$", "อยู่ไกลร้านค้าเกินไป" },
	{ "^Already at the maximum level$", "อัปเกรดเต็มแล้ว" },
	{ "^Bought (.+)$", "ซื้อ %1 แล้ว" },
	{
		"^DAY (%d+) of (%d+) %- loot, repair, get ready$",
		"วันที่ %1 จาก %2 - หาของ ซ่อมยาน เตรียมตัว",
	},
	{ "^NIGHT (%d+) %- BOSS NIGHT$", "คืนที่ %1 - คืนบอส!" },
	{ "^NIGHT (%d+) %- they are coming$", "คืนที่ %1 - พวกมันมาแล้ว" },
}
local function localize(text: string): string
	if not thai then
		return text
	end
	for _, rule in TOAST_TH do
		local out, count = string.gsub(text, rule[1], rule[2])
		if count > 0 then
			return out
		end
	end
	return text
end

-- Sits under the objective line and stays clear of the left panel and of the
-- O2 / EAT / HIT buttons on the right (they are 184 px wide on every phone).
local toast = label({
	AnchorPoint = Vector2.new(0.5, 0),
	Position = UDim2.new(0.5, 0, 0, 74),
	Size = UDim2.new(1, -430, 0, 40),
	Text = "",
	TextColor3 = Color3.fromRGB(255, 235, 140),
	TextWrapped = true,
	BackgroundColor3 = Color3.fromRGB(15, 18, 26),
	ZIndex = 6,
})
corner(toast, 8)
-- One toast at a time, in order: with others waiting each shows 1.6 s, the last 3.5 s.
local toastQueue: { string } = {}
local toastBusy = false
local function runToasts()
	if toastBusy then
		return
	end
	toastBusy = true
	while #toastQueue > 0 do
		toast.Text = table.remove(toastQueue, 1) :: string
		toast.BackgroundTransparency = 0.35
		local shownFor = 0
		while shownFor < 3.5 and not (shownFor >= 1.6 and #toastQueue > 0) do
			task.wait(0.1)
			shownFor += 0.1
		end
	end
	toast.Text = ""
	toast.BackgroundTransparency = 1
	toastBusy = false
end
toastRemote.OnClientEvent:Connect(function(text: string)
	local shown = localize(text)
	if shown == "" then
		return
	end
	-- a repeat of what is showing, or of the last one waiting, adds nothing
	if shown == toast.Text or shown == toastQueue[#toastQueue] then
		return
	end
	if #toastQueue >= 5 then
		table.remove(toastQueue, 1) -- too many at once: drop the oldest waiting one
	end
	table.insert(toastQueue, shown)
	task.spawn(runToasts)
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
	shipLabel.Text = string.format("SHIP %d%%   LIVES %d", state:GetAttribute("Ship"), state:GetAttribute("Lives") or 0)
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

	local function say(th: string, en: string)
		objective.Text = if thai then th else en
	end
	local survivor = state:GetAttribute("Survivor") or ""
	local launch = state:GetAttribute("Launch") or 0
	local downFor = player:GetAttribute("Down") or 0
	if state:GetAttribute("Outcome") ~= "" then
		objective.Text = ""
	elseif downFor > 0 and player:GetAttribute("DownLast") then
		say(
			"ชีวิตทีมหมด! ถ้าไม่มีใครชุบใน "
				.. downFor
				.. " วินาที ภารกิจล้มเหลว",
			"NO LIVES LEFT! The run is lost in " .. downFor .. " s unless someone revives you"
		)
	elseif downFor > 0 then
		say(
			"คุณล้ม! รอเพื่อนชุบ หรือกลับฐานใน "
				.. downFor
				.. " วินาที",
			"YOU ARE DOWN! Wait for a revive, or back at the base in " .. downFor .. " s"
		)
	elseif downFor < 0 then
		say(
			"ชีวิตทีมหมด: รอเพื่อนมาชุบ หรือรอถึงเช้า",
			"NO LIVES LEFT: wait for a teammate or for dawn"
		)
	elseif launch > 0 then
		say(
			"ป้องกันยาน! บินออกใน " .. launch .. " วินาที",
			"DEFEND THE SHIP! Lift-off in " .. launch .. " s"
		)
	elseif state:GetAttribute("Leak") then
		say(
			"ออกซิเจนรั่ว: ไปปิดช่องสีแดงที่ผนังด้านใต้ของฐาน",
			"OXYGEN LEAK: Seal the red vent on the base's south wall"
		)
	elseif night then
		say(
			"กลางคืน: เอเลี่ยนบุกเป็นระลอก อยู่ด้วยกันแล้วกด HIT",
			"NIGHT: aliens attack in waves - stick together and press HIT"
		)
	elseif state:GetAttribute("RobotAlive") then
		say(
			"หุ่นยามคลั่งในโกดัง: กด HIT ทำลายมัน",
			"ROGUE ROBOT in the Cargo Bay: destroy it with HIT"
		)
	elseif survivor == "following" then
		say(
			"พาผู้รอดชีวิตเข้าฐานให้ได้",
			"Lead the survivor into the base"
		)
	elseif survivor == "waiting" then
		say(
			"ผู้รอดชีวิตรออยู่ในโกดัง: แตะ Help",
			"A survivor waits in the Cargo Bay: tap Help"
		)
	elseif state:GetAttribute("MeteorsActive") then
		say("ฝนอุกกาบาต! หลบวงสีแดง", "METEOR SHOWER! Dodge the red circles")
	elseif (state:GetAttribute("Chunks") or 0) > 0 then
		say(
			"เก็บก้อนอุกกาบาตเรืองแสง ("
				.. state:GetAttribute("Chunks")
				.. " ก้อน)",
			"Collect the glowing meteor chunks (" .. state:GetAttribute("Chunks") .. " left)"
		)
	elseif state:GetAttribute("SecretUp") and state:GetAttribute("SecretOpen") then
		say(
			"ห้องลับเปิดแล้ว: เข้าไปเปิดหีบ",
			"The hidden room is open: go in and open the cache"
		)
	elseif state:GetAttribute("SecretUp") then
		say(
			"หาประตูลับ: ผนังโกดังมีรอยต่อเรืองแสงสีม่วง",
			"Find the hidden door: a Cargo Bay wall has a glowing purple seam"
		)
	elseif state:GetAttribute("SupplyUp") then
		say(
			"เสบียงตกในโกดัง: ไปเปิดเลย",
			"A supply drop is in the Cargo Bay: open it"
		)
	elseif state:GetAttribute("Ship") >= 100 then
		say(
			"ยานพร้อม: กด LAUNCH แล้วป้องกันยาน",
			"SHIP READY: press LAUNCH and defend it"
		)
	elseif state:GetAttribute("TraderUp") then
		say(
			"ยานพ่อค้าอยู่ในฐาน: มีข้อเสนอพิเศษ 3 อย่างถึงค่ำ",
			"The trader ship is in the base: three special offers until nightfall"
		)
	elseif state:GetAttribute("Scrap") >= Config.REPAIR_COST then
		say(
			"มี scrap แล้ว: กลับฐานไปซ่อมยานหรือซื้อของ",
			"You have scrap: repair the ship or shop in the base"
		)
	else
		say(
			"ไป Cargo Bay เปิดกล่องสีส้มเพื่อหา scrap",
			"Go to the Cargo Bay and open orange crates for scrap"
		)
	end
	do
		local rank, into, need = Config.rank(player:GetAttribute("XP") or 0)
		rankLabel.Text = (if thai then "แรงก์ " else "RANK ")
			.. rank
			.. (if need then "  " .. into .. "/" .. need .. " XP" else "  MAX")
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
