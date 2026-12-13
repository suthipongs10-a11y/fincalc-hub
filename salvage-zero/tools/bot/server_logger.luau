-- Server logger for bot runs. NOT part of the game: Rojo only builds src/.
-- Paste into the Studio MCP execute_luau tool (Server) after a play test has started.
-- One line per phase goes to ServerStorage.BotStats; errors and warnings to its child Errors.
local SS = game:GetService("ServerStorage")
local RS = game:GetService("ReplicatedStorage")
local Players = game:GetService("Players")
local LogService = game:GetService("LogService")
local old = SS:FindFirstChild("BotStats")
if old then old:Destroy() end
local v = Instance.new("StringValue") v.Name = "BotStats" v.Parent = SS
local errs = Instance.new("StringValue") errs.Name = "Errors" errs.Parent = v
local state = RS:WaitForChild("GameState")
LogService.MessageOut:Connect(function(m, t)
	if not v.Parent then return end
	if t == Enum.MessageType.MessageError or t == Enum.MessageType.MessageWarning then
		if #errs.Value < 6000 then
			errs.Value ..= string.format("[d%s %s %s] %s\n", tostring(state:GetAttribute("Day")), tostring(state:GetAttribute("Phase")), tostring(state:GetAttribute("TimeLeft")), string.sub(m, 1, 200))
		end
	end
end)
local s
local function reset()
	s = { deaths = 0, dmg = 0, minHP = 999, minO2 = 999, minHunger = 999, gained = 0, maxCre = 0, outside = 0, ev = "" }
end
reset()
local lastScrap = state:GetAttribute("Scrap")
local lastHP = nil
local curDay, curPhase = state:GetAttribute("Day"), state:GetAttribute("Phase")
local function flush()
	v.Value ..= string.format("D%d %s [%s] | deaths %d lives %d dmg %d minHP %d minO2 %d minHunger %d | scrap+ %d scrapNow %d ship %d food %d o2 %d W%d A%d | maxCre %d outside %ds | %s\n",
		curDay, curPhase, s.ev, s.deaths, state:GetAttribute("Lives") or -1, s.dmg, s.minHP, s.minO2, s.minHunger, s.gained, state:GetAttribute("Scrap"), state:GetAttribute("Ship"),
		state:GetAttribute("Food"), state:GetAttribute("Canisters"), state:GetAttribute("WeaponLevel"), state:GetAttribute("ArmorLevel"), s.maxCre, s.outside, tostring(state:GetAttribute("Outcome")))
	reset()
end
local function hook(player)
	local function onChar(char)
		local hum = char:WaitForChild("Humanoid", 10)
		if not hum then return end
		lastHP = hum.Health
		hum.Died:Connect(function()
			s.deaths += 1
			local root = char:FindFirstChild("HumanoidRootPart")
			local f = workspace:FindFirstChild("Creatures")
			v.Value ..= string.format("  DEATH d%d %s t=%d at %s creatures=%d o2=%d hunger=%d launch=%d\n", state:GetAttribute("Day"), state:GetAttribute("Phase"), state:GetAttribute("TimeLeft"),
				root and tostring(root.Position) or "?", f and #f:GetChildren() or 0, player:GetAttribute("Oxygen") or -1, player:GetAttribute("Hunger") or -1, state:GetAttribute("Launch"))
		end)
	end
	player.CharacterAdded:Connect(onChar)
	if player.Character then task.spawn(onChar, player.Character) end
end
Players.PlayerAdded:Connect(hook)
for _, p in Players:GetPlayers() do hook(p) end
state:GetAttributeChangedSignal("Launch"):Connect(function()
	local l = state:GetAttribute("Launch")
	if l == 40 or l == 0 then v.Value ..= string.format("  LAUNCH=%d at d%d %s t=%d\n", l, state:GetAttribute("Day"), state:GetAttribute("Phase"), state:GetAttribute("TimeLeft")) end
end)
state:GetAttributeChangedSignal("Lives"):Connect(function()
	v.Value ..= string.format("  LIVES=%d at d%d %s t=%d boss=%d\n", state:GetAttribute("Lives"), state:GetAttribute("Day"), state:GetAttribute("Phase"), state:GetAttribute("TimeLeft"), state:GetAttribute("BossMax"))
end)
task.spawn(function()
	while v.Parent do
		task.wait(0.5)
		local day, phase = state:GetAttribute("Day"), state:GetAttribute("Phase")
		if day ~= curDay or phase ~= curPhase then
			flush()
			curDay, curPhase = day, phase
		end
		local e = state:GetAttribute("Events")
		if e and e ~= "" then s.ev = e end
		local scrap = state:GetAttribute("Scrap")
		if scrap > lastScrap then s.gained += scrap - lastScrap end
		lastScrap = scrap
		local f = workspace:FindFirstChild("Creatures")
		if f then s.maxCre = math.max(s.maxCre, #f:GetChildren()) end
		for _, p in Players:GetPlayers() do
			local char = p.Character
			local hum = char and char:FindFirstChildOfClass("Humanoid")
			local root = char and char:FindFirstChild("HumanoidRootPart")
			if hum and root and hum.Health > 0 then
				if lastHP and hum.Health < lastHP then s.dmg += lastHP - hum.Health end
				lastHP = hum.Health
				s.minHP = math.min(s.minHP, hum.Health)
				s.minO2 = math.min(s.minO2, p:GetAttribute("Oxygen") or 100)
				s.minHunger = math.min(s.minHunger, p:GetAttribute("Hunger") or 100)
				if root.Position.X > 35 then s.outside += 0.5 end
			end
		end
		if state:GetAttribute("Outcome") ~= "" and not v:GetAttribute("Ended") then
			v:SetAttribute("Ended", true)
			flush()
			v.Value ..= "RUN ENDED: " .. state:GetAttribute("Outcome") .. "\n"
		elseif state:GetAttribute("Outcome") == "" then
			v:SetAttribute("Ended", nil)
		end
	end
end)
return string.format("logger on; day %d %s t=%d scrap %d", curDay, curPhase, state:GetAttribute("TimeLeft"), lastScrap)
