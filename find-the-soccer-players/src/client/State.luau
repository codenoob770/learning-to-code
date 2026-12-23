-- What this player's screen knows. The server sends it, the screens listen.
local State = { ready = false, found = {}, hints = {}, visited = {}, trails = {}, coins = 0, goals = 0, boots = 0, party = {}, invites = {}, canSave = true, count = 0 }
local listeners = {}
function State.onChange(fn) table.insert(listeners, fn) end
function State.apply(new)
	for key, value in new do
		if key == "found" or key == "hints" or key == "visited" or key == "trails" then
			local set = {}
			for _, id in value do set[id] = true end
			State[key] = set
		else State[key] = value end
	end
	State.trail, State.buddy = new.trail, new.buddy
	State.count, State.ready = #new.found, true
	for _, fn in listeners do fn() end
end
return State
