-- Permanent progress: crew rank. Every run, won or lost, pays XP to the players who are
-- there at the end; XP is saved to the account and never spent. Each rank above 1 adds
-- starting scrap to every run the player is in.
local DataStoreService = game:GetService("DataStoreService")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local Config = require(ReplicatedStorage.Shared.Config)

local Progress = {}

type Save = { xp: number, runs: number, wins: number }

local store: DataStore? = nil
local saves: { [Player]: Save } = {}
local paid: { [number]: boolean } = {} -- user ids whose starting scrap was paid this run
local state: Instance
local toast: (Player?, string) -> ()

local function publish(player: Player)
	local save = saves[player]
	if save then
		player:SetAttribute("XP", save.xp)
		player:SetAttribute("Runs", save.runs)
		player:SetAttribute("Wins", save.wins)
	end
end

-- Players whose save could not be read: never written, or the blank save would
-- replace the real one.
local unread: { [Player]: boolean } = setmetatable({}, { __mode = "k" }) :: any

local function persist(player: Player)
	local save = saves[player]
	if not (store and save) or unread[player] then
		return
	end
	local payload = { xp = save.xp, runs = save.runs, wins = save.wins }
	task.spawn(function()
		local ok, err = pcall(function()
			(store :: DataStore):SetAsync("u" .. player.UserId, payload)
		end)
		if not ok then
			warn("Progress save failed: " .. tostring(err))
		end
	end)
end

local function number(value: any): number
	return if type(value) == "number" and value >= 0 then math.floor(value) else 0
end

local function load(player: Player)
	local save: Save = { xp = 0, runs = 0, wins = 0 }
	if store then
		local ok, result
		for attempt = 1, 4 do
			ok, result = pcall(function()
				return (store :: DataStore):GetAsync("u" .. player.UserId)
			end)
			if ok or not player.Parent then
				break
			end
			task.wait(attempt * 2)
		end
		if not ok then
			unread[player] = true
			warn("Crew rank save could not be read: " .. tostring(result))
		end
		if ok and type(result) == "table" then
			save.xp = number(result.xp)
			save.runs = number(result.runs)
			save.wins = number(result.wins)
		end
	end
	if player.Parent then
		saves[player] = save
		publish(player)
	end
end

-- Starting scrap this player's rank is worth.
local function scrapFor(player: Player): number
	local save = saves[player]
	if not save then
		return 0
	end
	return (Config.rank(save.xp) - 1) * Config.RANK_START_SCRAP
end

local paidTotal = 0 -- starting scrap paid this run, for the team cap

-- Pays a player's starting scrap once per run. Returns what was paid.
local function payStart(player: Player): number
	if paid[player.UserId] or not saves[player] then
		return 0
	end
	paid[player.UserId] = true
	local amount = math.min(scrapFor(player), Config.RANK_START_SCRAP_MAX - paidTotal)
	paidTotal += math.max(0, amount)
	if amount > 0 then
		state:SetAttribute("Scrap", (state:GetAttribute("Scrap") :: number) + amount)
	end
	return amount
end

-- Call when a run starts (after the stock was reset).
function Progress.startRun()
	paid = {}
	paidTotal = 0
	local total = 0
	for _, player in Players:GetPlayers() do
		total += payStart(player)
	end
	if total > 0 then
		-- after the "DAY 1" and event toasts: the HUD shows one toast at a time
		task.delay(6.5, toast, nil, "Crew rank bonus: the team starts with +" .. total .. " scrap")
	end
end

-- Call when a run ends. Everyone still here earns XP for the days reached, more for a win.
function Progress.finishRun(day: number, won: boolean)
	local gain = day * Config.XP_PER_DAY + (if won then Config.XP_WIN else 0)
	for _, player in Players:GetPlayers() do
		local save = saves[player]
		if save then
			local before = Config.rank(save.xp)
			save.xp += gain
			save.runs += 1
			if won then
				save.wins += 1
			end
			publish(player)
			persist(player)
			local rank, into, need = Config.rank(save.xp)
			toast(
				player,
				"Run over: +"
					.. gain
					.. " XP (rank "
					.. rank
					.. (if need then ", " .. into .. "/" .. need else ", top rank")
					.. ")"
			)
			if rank > before then
				-- after the "Run over" toast has been read
				task.delay(
					4,
					toast,
					player,
					"RANK UP! Rank "
						.. rank
						.. ": your team starts every run with +"
						.. (rank - 1) * Config.RANK_START_SCRAP
						.. " scrap"
				)
			end
		end
	end
end

function Progress.init(gameState: Instance, toastFn: (Player?, string) -> ())
	state = gameState
	toast = toastFn
	local ok, result = pcall(function()
		return DataStoreService:GetDataStore("SZProgress_v1")
	end)
	if ok and RunService:IsStudio() then
		-- Studio play tests have no DataStore access: progress lasts for the session only
	elseif ok then
		store = result
	else
		warn("Progress saving is unavailable: " .. tostring(result))
	end

	local function onPlayer(player: Player)
		load(player)
		-- someone who joins on the first morning still brings their starting scrap
		if
			saves[player]
			and state:GetAttribute("Day") == 1
			and state:GetAttribute("Phase") == "Day"
			and state:GetAttribute("Outcome") == ""
		then
			local amount = payStart(player)
			if amount > 0 then
				toast(nil, player.DisplayName .. "'s crew rank adds +" .. amount .. " scrap")
			end
		end
	end
	Players.PlayerAdded:Connect(onPlayer)
	for _, player in Players:GetPlayers() do
		task.spawn(onPlayer, player)
	end
	Players.PlayerRemoving:Connect(function(player)
		saves[player] = nil
	end)
end

return Progress
