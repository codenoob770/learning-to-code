-- Co-op parties. Everyone in a party shares every find.
local Config = require(game:GetService("ReplicatedStorage").Shared.Config)
local Party = { of = {}, invites = {} } -- of[UserId] = party { members = {player, ...} }, invites[UserId][fromUserId] = fromPlayer

function Party.members(player) -- always includes the player
	local party = Party.of[player.UserId]
	return party and party.members or { player }
end

function Party.together(a, b)
	return a == b or (Party.of[a.UserId] ~= nil and Party.of[a.UserId] == Party.of[b.UserId])
end

function Party.invite(from, to)
	if from == to then return false, "You can't invite yourself!" end
	if Party.together(from, to) then return false, "You are already a team!" end
	if #Party.members(from) >= Config.MaxPartySize then return false, "Your party is full" end
	Party.invites[to.UserId] = Party.invites[to.UserId] or {}
	Party.invites[to.UserId][from.UserId] = from
	return true
end

function Party.decline(player, fromId)
	if Party.invites[player.UserId] then Party.invites[player.UserId][fromId] = nil end
end

function Party.leave(player)
	local party = Party.of[player.UserId]
	if not party then return {} end
	Party.of[player.UserId] = nil
	local rest = {}
	for _, m in party.members do if m ~= player then table.insert(rest, m) end end
	party.members = rest
	if #rest == 1 then Party.of[rest[1].UserId] = nil end -- a party of one is not a party
	return rest
end

function Party.join(player, leader) -- puts player in leader's party
	if Party.together(player, leader) then return true end
	if #Party.members(leader) >= Config.MaxPartySize then return false, "That party is full" end
	Party.leave(player)
	local party = Party.of[leader.UserId]
	if not party then
		party = { members = { leader } }
		Party.of[leader.UserId] = party
	end
	table.insert(party.members, player)
	Party.of[player.UserId] = party
	Party.decline(player, leader.UserId)
	Party.decline(leader, player.UserId)
	return true
end

function Party.accept(player, fromId)
	local list = Party.invites[player.UserId]
	local from = list and list[fromId]
	if not from then return false, "That invite is gone" end
	list[fromId] = nil
	if not from.Parent then return false, "They left the game" end
	return Party.join(player, from)
end

function Party.forget(player) -- player left the server
	Party.leave(player)
	Party.invites[player.UserId] = nil
	for _, list in Party.invites do list[player.UserId] = nil end
end

return Party
