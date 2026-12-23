-- Saves what every player has found. Finds are only ever added, never lost.
local DataStoreService = game:GetService("DataStoreService")
local Data = { sessions = {} } -- sessions[UserId] = everything we know about that player
local SETS = { "found", "hints", "visited", "zonesDone", "gates", "trails" }

local store
do
	local ok, result = pcall(function() return DataStoreService:GetDataStore("FindTheSoccerPlayers_v1") end)
	if ok then store = result else warn("Saving is off (publish the game to turn it on): " .. tostring(result)) end
end

local function blank()
	return { found = {}, hints = {}, visited = { stadium = true }, zonesDone = {}, gates = {}, trails = {}, coins = 0, goals = 0, boots = 0, mates = {}, trail = nil, buddy = nil }
end

local function mix(into, saved, addCoins) -- put saved progress into a session
	if type(saved) ~= "table" then return into end
	for _, name in SETS do
		if type(saved[name]) == "table" then for key in saved[name] do into[name][key] = true end end
	end
	into.goals = math.max(into.goals, tonumber(saved.goals) or 0)
	into.boots = math.max(into.boots, tonumber(saved.boots) or 0)
	if addCoins then
		into.coins += tonumber(saved.coins) or 0
		into.trail = into.trail or saved.trail
		into.buddy = into.buddy or saved.buddy
		if next(into.mates) == nil and type(saved.mates) == "table" then into.mates = saved.mates end
	end
	return into
end

function Data.get(player) return Data.sessions[player.UserId] end

function Data.load(player)
	local s = blank()
	s.loaded = false -- true once we have safely read the old save
	if store then
		for try = 1, 3 do
			local ok, saved = pcall(function() return store:GetAsync("u_" .. player.UserId) end)
			if ok then
				mix(s, saved, true)
				s.loaded = true
				break
			end
			warn("Could not read the save (try " .. try .. "): " .. tostring(saved))
			if try < 3 then task.wait(try) end
		end
	end
	s.canSave = store ~= nil and s.loaded
	if player.Parent then Data.sessions[player.UserId] = s end
	return s
end

function Data.save(player)
	local s = Data.sessions[player.UserId]
	if not s or not store or s.saving then return false end
	s.saving = true
	s.dirty = false
	local ok, result = pcall(function()
		return store:UpdateAsync("u_" .. player.UserId, function(old)
			-- if the first read failed, the old coins still have to be added
			if not s.loaded then mix(s, old, true) s.loaded = true else mix(s, old, false) end
			local out = { coins = s.coins, goals = s.goals, boots = s.boots, trail = s.trail, buddy = s.buddy, mates = s.mates }
			for _, name in SETS do out[name] = s[name] end
			return out
		end)
	end)
	s.saving = false
	if ok then s.canSave = true else s.dirty = true warn("Could not save: " .. tostring(result)) end
	return ok
end

function Data.count(s) local n = 0 for _ in s.found do n += 1 end return n end

return Data
