-- SALVAGE ZERO HUD: built for phones first (big touch buttons), works on PC too.
local LogService = game:GetService("LogService")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local UserInputService = game:GetService("UserInputService")

local Config = require(ReplicatedStorage:WaitForChild("Shared"):WaitForChild("Config"))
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

-- Toast messages.
local toast = label({
	AnchorPoint = Vector2.new(0.5, 0),
	Position = UDim2.new(0.5, 0, 0, 54),
	Size = UDim2.new(0.6, 0, 0, 34),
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
	if messageType == Enum.MessageType.MessageError then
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
