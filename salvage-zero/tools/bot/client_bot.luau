-- Test bot for the PC session. NOT part of the game: Rojo only builds src/.
-- Paste into the Studio MCP execute_luau tool (Client) after a play test has started.
-- It walks with Humanoid:MoveTo, presses the real ProximityPrompts (top-down camera, because
-- a prompt can only be pressed while it is on screen), fights, eats, uses oxygen, buys
-- upgrades and medkits, repairs and launches. Its notes go to the StringValues BotLog and
-- ToastLog under the player.
local Players = game:GetService("Players")
local RS = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local player = Players.LocalPlayer
local state = RS:WaitForChild("GameState")
local action = RS:WaitForChild("Remotes"):WaitForChild("Action")
local run = (player:GetAttribute("BotRun") or 0) + 1
player:SetAttribute("BotRun", run)
local logv = player:FindFirstChild("BotLog")
if not logv then logv = Instance.new("StringValue") logv.Name = "BotLog" logv.Parent = player end
local toasts = player:FindFirstChild("ToastLog")
if not toasts then
	toasts = Instance.new("StringValue") toasts.Name = "ToastLog" toasts.Parent = player
	RS.Remotes.Toast.OnClientEvent:Connect(function(t) toasts.Value ..= t .. "\n" end)
end
local function A(n) return state:GetAttribute(n) end
local function log(s)
	logv.Value ..= string.format("[d%d %s %d] %s\n", A("Day"), A("Phase"), A("TimeLeft"), s)
end
local function alive() return player:GetAttribute("BotRun") == run end
local function parts()
	local c = player.Character
	local h = c and c:FindFirstChildOfClass("Humanoid")
	local r = c and c:FindFirstChild("HumanoidRootPart")
	if h and r and h.Health > 0 then return h, r end
	return nil, nil
end
for _, d in player.PlayerGui:WaitForChild("Hud"):GetChildren() do
	if d:IsA("Frame") and d.Visible and d.AnchorPoint == Vector2.new(0.5, 0.5) and d.Size.Y.Scale > 0.5 then d.Visible = false end
end
local cam = workspace.CurrentCamera
RunService:BindToRenderStep("BotCam", Enum.RenderPriority.Camera.Value + 1, function()
	if not alive() then RunService:UnbindFromRenderStep("BotCam") cam.CameraType = Enum.CameraType.Custom return end
	local _, r = parts()
	if r then
		cam.CameraType = Enum.CameraType.Scriptable
		cam.CFrame = CFrame.lookAt(r.Position + Vector3.new(0, 45, 14), r.Position)
	end
end)
local function inBase(p) return math.abs(p.X + 20) <= 55 and math.abs(p.Z) <= 48 end
local HOME = Vector3.new(10, 3, 10)
local lastAtk, lastEat, lastO2, lastBuy = 0, 0, 0, 0
local function nearestCreature(pos)
	local best, bd = nil, math.huge
	local f = workspace:FindFirstChild("Creatures")
	if f then
		for _, c in f:GetChildren() do
			local d = (c:GetPivot().Position - pos).Magnitude
			if d < bd then best, bd = c, d end
		end
	end
	return best, bd
end
local function upkeep()
	local h, r = parts()
	if not h then return end
	local now = os.clock()
	if (player:GetAttribute("Hunger") or 100) < 40 and A("Food") >= 1 and now - lastEat > 2 then
		lastEat = now action:FireServer("Eat") log("eat")
	end
	if (player:GetAttribute("Oxygen") or 100) < 25 and not inBase(r.Position) and A("Canisters") >= 1 and now - lastO2 > 2 then
		lastO2 = now action:FireServer("Oxygen") log("use O2 canister")
	end
	local c, d = nearestCreature(r.Position)
	if c and d <= 10.5 + ((c:GetAttribute("Reach") or 1) - 1) * 3 and now - lastAtk >= 0.47 then
		lastAtk = now action:FireServer("Attack")
	end
end
local DOORS = { 35, 75, 175 }
local function waypoint(pos, target)
	local plane
	for _, x in DOORS do
		if (pos.X - x) * (target.X - x) < 0 then
			if not plane or math.abs(pos.X - x) < math.abs(pos.X - plane) then plane = x end
		end
	end
	if not plane then
		-- secret room: go through the gap in the Cargo Bay south wall (x 125, z 40)
		if (pos.Z - 40) * (target.Z - 40) < 0 and pos.X > 75 then
			local dir = if target.Z > pos.Z then 1 else -1
			if math.abs(pos.X - 125) > 1.5 then return Vector3.new(125, pos.Y, 40 - dir * 4) end
			return Vector3.new(125, pos.Y, 40 + dir * 4)
		end
		return target
	end
	local dir = if target.X > pos.X then 1 else -1
	if pos.Z > 41 then return Vector3.new(125, pos.Y, 36) end
	if math.abs(pos.Z) > 2 then return Vector3.new(plane - dir * 4, pos.Y, 0) end
	return Vector3.new(plane + dir * 4, pos.Y, 0)
end
local function goTo(target, reach, timeout)
	local t0 = os.clock()
	local lastPos, lastT, stuck = nil, os.clock(), 0
	while alive() do
		local h, r = parts()
		if not h then return false end
		local flat = Vector3.new(target.X - r.Position.X, 0, target.Z - r.Position.Z)
		if flat.Magnitude <= reach then return true end
		if os.clock() - t0 > timeout then return false end
		local wp = waypoint(r.Position, target)
		h:MoveTo(Vector3.new(wp.X, r.Position.Y, wp.Z))
		upkeep()
		if os.clock() - lastT > 1 then
			if lastPos and (r.Position - lastPos).Magnitude < 1.5 then
				stuck += 1
				h.Jump = true
				local side = Vector3.new(-flat.Z, 0, flat.X).Unit * (if stuck % 2 == 0 then 7 else -7)
				h:MoveTo(r.Position + side)
				task.wait(0.7)
				if stuck >= 6 then
					log("STUCK at " .. tostring(r.Position) .. " going to " .. tostring(target))
					return false
				end
			else
				stuck = 0
			end
			lastPos, lastT = r.Position, os.clock()
		end
		task.wait(0.15)
	end
	return false
end
local black = {}
local presses = {}
local function use(prompt, timeout)
	local part = prompt.Parent
	if not (part and part:IsA("BasePart")) then return false end
	goTo(part.Position, math.max(4, prompt.MaxActivationDistance - 5), timeout or 20)
	local h, r = parts()
	if not h then return false end
	if (r.Position - part.Position).Magnitude <= prompt.MaxActivationDistance and prompt.Enabled then
		task.wait(0.1)
		prompt:InputHoldBegin()
		task.wait(0.1)
		prompt:InputHoldEnd()
		task.wait(0.25)
		presses[prompt] = (presses[prompt] or 0) + 1
		if presses[prompt] >= 3 and prompt.Parent and prompt.Enabled and prompt.Name ~= "RepairPrompt" then
			black[prompt] = true
			log("gave up on " .. prompt.ObjectText .. " after 3 presses")
		end
		return true
	end
	return false
end
local function pickTarget(r)
	local best, bd, survivor
	for _, d in workspace:GetDescendants() do
		if d:IsA("ProximityPrompt") and d.Enabled and not black[d] and d.Parent:IsA("BasePart") then
			local p = d.Parent.Position
			local hidden = d.ObjectText == "Hidden Cache" and not A("SecretOpen")
			-- the Medical Bay has its own rules (medBay below); nothing past its door until it is open
			local med = d.ObjectText == "Medical Bay" or d.ObjectText == "Med Station" or d.ObjectText == "Clone Vat"
			if med or (p.X > 172 and not A("MedOpen")) then hidden = true end
			if d.Parent.Name == "TurretSocket" then hidden = true end -- turretStep below
			if p.X > 75 and p.Y > -5 and not hidden then
				if d.ObjectText == "Survivor" then
					survivor = d
				else
					local dist = (p - r.Position).Magnitude
					if not bd or dist < bd then best, bd = d, dist end
				end
			end
		end
	end
	return best, survivor
end
local function baseChunk(r)
	local best, bd
	local ev = workspace:FindFirstChild("Events")
	for _, c in ev and ev:GetChildren() or {} do
		if c.Name == "MeteorChunk" and c.Position.X < 35 then
			local pr = c:FindFirstChildOfClass("ProximityPrompt")
			if pr and pr.Enabled and not black[pr] then
				local dist = (c.Position - r.Position).Magnitude
				if not bd or dist < bd then best, bd = pr, dist end
			end
		end
	end
	return best
end
-- trader ship: hull plates when affordable, a field kit when hurt, a rare egg with spare scrap
local function traderOffer(h)
	local ev = workspace:FindFirstChild("Events")
	for _, pod in ev and ev:GetChildren() or {} do
		local g = pod.Name == "TraderPod" and pod:FindFirstChild("Goods")
		local pr = g and g:FindFirstChildOfClass("ProximityPrompt")
		if pr and pr.Enabled and not black[pr] then
			local t = pr.ObjectText
			if string.find(t, "^Hull") and A("Scrap") >= 30 and A("Ship") < 100 then return pr end
			if string.find(t, "^Field Kit") and A("Scrap") >= 14 and h.Health < h.MaxHealth * 0.6 then return pr end
			if string.find(t, "^Rare Egg") and A("Scrap") >= 60 then return pr end
		end
	end
end
local shipPrompt
local function findShip()
	if shipPrompt and shipPrompt.Parent then return shipPrompt end
	for _, d in workspace:GetDescendants() do
		if d:IsA("ProximityPrompt") and d.Name == "RepairPrompt" then shipPrompt = d return d end
	end
end
local function buy(id)
	action:FireServer("Buy", id)
	log("buy " .. id .. " (scrap " .. A("Scrap") .. ")")
	task.wait(0.35)
end
local function shop()
	local day = A("Day")
	if A("Food") < 1 and A("Scrap") >= 6 then buy("food") end
	if A("Canisters") < 1 and A("Scrap") >= 8 then buy("o2") end
	local wantW, wantA = math.min(4, math.ceil(day / 2)), math.min(3, day // 2)
	local n = 0
	while A("WeaponLevel") < wantW and A("Scrap") >= 15 * (A("WeaponLevel") + 1) and n < 5 do buy("weapon") n += 1 end
	while A("ArmorLevel") < wantA and A("Scrap") >= 15 * (A("ArmorLevel") + 1) and n < 10 do buy("armor") n += 1 end
end
local idle = 0
-- Medical Bay, like a sensible player: unlock from day 2, heal when hurt, buy a clone
-- only when the team is below the starting lives.
local healedDay, clonedDay = 0, 0
local function medPrompt(name)
	for _, d in workspace:GetDescendants() do
		if d:IsA("ProximityPrompt") and d.ObjectText == name then return d end
	end
end
local function medBay(h)
	local day, tl = A("Day"), A("TimeLeft")
	if tl <= 35 or (player:GetAttribute("Oxygen") or 100) < 50 then return false end
	local name
	if not A("MedOpen") then
		if day >= 2 and A("Scrap") >= 40 then name = "Medical Bay" end
	elseif healedDay ~= day and h.Health < h.MaxHealth * 0.6 then
		name = "Med Station"
	elseif clonedDay ~= day and A("Lives") < 3 and A("Scrap") >= 50 then
		name = "Clone Vat"
	end
	local pr = name and medPrompt(name)
	if not (pr and pr.Enabled and not black[pr]) then return false end
	local hp, scrap, lives = h.Health, A("Scrap"), A("Lives")
	if not use(pr, 20) then
		black[pr] = true
		log("could not use " .. name)
		return true
	end
	task.wait(0.3)
	if name == "Med Station" then healedDay = day elseif name == "Clone Vat" then clonedDay = day end
	log(string.format("medbay: %s hp %d->%d scrap %d->%d lives %d->%d open %s", name, hp, h.Health, scrap, A("Scrap"), lives, A("Lives"), tostring(A("MedOpen"))))
	return true
end
-- Turrets: build or upgrade whenever the team can pay, cheapest first. A base socket only
-- from inside the base, the Cargo Bay one only when already near it (no special trips).
local function turretStep(r)
	if A("TimeLeft") <= 15 then return false end
	local best, bc, bd
	local folder = workspace:FindFirstChild("Defenses")
	for _, d in folder and folder:GetDescendants() or {} do
		if d:IsA("ProximityPrompt") and d.Parent.Name == "TurretSocket" and d.Enabled and not black[d] then
			local cost = tonumber(string.match(d.ActionText, "(%d+) scrap"))
			local p = d.Parent.Position
			local near = if inBase(p) then inBase(r.Position) else (p - r.Position).Magnitude < 60
			local dist = (p - r.Position).Magnitude
			if cost and near and A("Scrap") >= cost and (not bc or cost < bc or (cost == bc and dist < bd)) then
				best, bc, bd = d, cost, dist
			end
		end
	end
	if not best then return false end
	local before, x = A("Scrap"), best.Parent.Position.X
	if not use(best, 15) then
		black[best] = true
		log("could not use the turret socket at x " .. math.floor(x))
		return true
	end
	task.wait(0.3)
	log(string.format("turret x %d: scrap %d->%d (cost %d)", x, before, A("Scrap"), bc))
	return true
end
local function dayStep()
	local h, r = parts()
	if not h then return end
	local tl = A("TimeLeft")
	if A("Leak") then
		local vent = workspace.Events:FindFirstChild("LeakVent")
		local pr = vent and vent:FindFirstChildOfClass("ProximityPrompt")
		if pr and not black[pr] and use(pr, 25) then
			task.wait(0.3)
			log("pressed leak vent, leak now " .. tostring(A("Leak")))
			return
		end
	end
	local home = inBase(r.Position)
	local oxygen = player:GetAttribute("Oxygen") or 100
	local needTime = math.max(0, r.Position.X - 35) / 16 + 6
	local lowO2 = oxygen < 22 and A("Canisters") < 1
	if not lowO2 and medBay(h) then return end
	if not lowO2 and turretStep(r) then return end
	if tl > needTime and not lowO2 and h.Health >= h.MaxHealth * 0.3 then
		local target, survivor = pickTarget(r)
		local robot
		if not target and A("RobotAlive") and h.Health >= h.MaxHealth * 0.5 then
			local f = workspace:FindFirstChild("Creatures")
			for _, c in f and f:GetChildren() or {} do
				if c:GetAttribute("Kind") == "robot" then robot = c end
			end
		end
		if not target and not robot then target = survivor end
		if (target or robot) and (not home or (tl > 28 and oxygen >= 60)) then
			if robot then
				goTo(robot:GetPivot().Position, 7, 1.5)
				upkeep()
			elseif not use(target, 12) then
				black[target] = true
				log("could not use " .. target.ObjectText .. " at " .. tostring(target.Parent.Position))
			else
				local t = target.ObjectText
				if t == "Loose Wall Panel" or t == "Hidden Cache" then log("pressed " .. t .. " scrap " .. A("Scrap")) end
			end
			return
		end
	elseif not home and (lowO2 or h.Health < h.MaxHealth * 0.3) and not player:GetAttribute("Retreating") then
		player:SetAttribute("Retreating", true)
		log(string.format("retreat: o2 %d hp %d", oxygen, h.Health))
	end
	if not home then
		goTo(HOME, 5, 3)
		return
	end
	player:SetAttribute("Retreating", nil)
	local chunk = baseChunk(r)
	if chunk then use(chunk, 10) return end
	shop()
	local offer = traderOffer(h)
	if offer then
		local name, before = offer.ObjectText, A("Scrap")
		if use(offer, 15) then
			task.wait(0.3)
			log("trader: " .. name .. " scrap " .. before .. " -> " .. A("Scrap") .. " ship " .. A("Ship"))
		else
			black[offer] = true
		end
		return
	end
	local sp = findShip()
	if sp and A("Launch") == 0 then
		if A("Ship") >= 100 then
			if h.Health >= h.MaxHealth * 0.7 and tl > 5 then
				if use(sp, 20) then log("LAUNCH pressed, hp " .. math.floor(h.Health)) end
				return
			end
		elseif A("Scrap") >= 10 then
			local before = A("Ship")
			if use(sp, 20) then
				task.wait(0.3)
				log("repair " .. before .. " -> " .. A("Ship"))
			else
				log("could not reach ship")
			end
			return
		end
	end
	upkeep()
	idle += 0.5
	task.wait(0.5)
end
local function nightStep()
	local h, r = parts()
	if not h then return end
	if not inBase(r.Position) then
		goTo(HOME, 5, 2)
		return
	end
	if h.Health < h.MaxHealth * 0.35 and A("Scrap") >= 12 and os.clock() - lastBuy > 1.5 then
		lastBuy = os.clock()
		if (r.Position - Vector3.new(26.5, 3, 20)).Magnitude > 28 then
			goTo(Vector3.new(20, 3, 16), 6, 3)
		end
		buy("medkit")
	end
	local c, d = nearestCreature(r.Position)
	if c and d < 45 and d > 7 then
		local p = c:GetPivot().Position
		if inBase(p) then h:MoveTo(Vector3.new(p.X, r.Position.Y, p.Z)) end
	elseif not c and (r.Position - HOME).Magnitude > 25 then
		h:MoveTo(HOME)
	end
	upkeep()
	task.wait(0.15)
end
task.spawn(function()
	local lastKey = ""
	log("bot started run " .. run)
	while alive() do
		local ok, err = pcall(function()
			local key = A("Day") .. A("Phase")
			if key ~= lastKey then
				if string.find(lastKey, "Day") then log("day idle seconds: " .. idle) end
				idle = 0
				black = {}
				presses = {}
				lastKey = key
			end
			if A("Outcome") ~= "" then task.wait(1) return end
			local h = parts()
			if not h then task.wait(0.5) return end
			if A("Phase") == "Night" or A("Launch") > 0 then nightStep() else dayStep() end
		end)
		if not ok then
			log("BOT ERROR " .. tostring(err))
			task.wait(1)
		end
		task.wait(0.05)
	end
end)
return "bot on d" .. A("Day") .. " " .. A("Phase") .. " " .. A("TimeLeft")
