-- FIND THE SOCCER PLAYERS: the server. It decides who found what, and shares every find with the whole party.
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local CollectionService = game:GetService("CollectionService")
local RunService = game:GetService("RunService")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config, Roster, Rarities, Zones = require(Shared.Config), require(Shared.Roster), require(Shared.Rarities), require(Shared.Zones)
local Shop, titleFor = require(Shared.Shop), require(Shared.Titles)
local zoneAt = require(Shared.ZoneAt)
local Data, Party = require(script.Data), require(script.Party)
local ToServer, ToClient = ReplicatedStorage.Remotes.ToServer, ReplicatedStorage.Remotes.ToClient

local TOTAL = #Roster.list
local zoneById = {}
for _, z in Zones do zoneById[z.id] = z end
local live = {} -- live[UserId] = things we only remember while you play

local function nameOf(entry) return Config.UseRealNames and entry.name or entry.nick end
local function toast(player, text, color) ToClient:FireClient(player, "Toast", text, color) end
local function rootOf(player)
	local character = player.Character
	local humanoid = character and character:FindFirstChildOfClass("Humanoid")
	return humanoid and humanoid.Health > 0 and character:FindFirstChild("HumanoidRootPart") or nil
end

---------------------------------------------------------------- telling players what is going on
local function push(player)
	local s = Data.get(player)
	if not s then return end
	local members, invites = {}, {}
	for _, m in Party.members(player) do
		local ms = Data.get(m)
		if m ~= player then table.insert(members, { id = m.UserId, name = m.DisplayName, found = ms and Data.count(ms) or 0 }) end
	end
	for id, from in Party.invites[player.UserId] or {} do table.insert(invites, { id = id, name = from.DisplayName }) end
	local list = function(set) local out = {} for key in set do table.insert(out, key) end return out end
	ToClient:FireClient(player, "State", {
		found = list(s.found), hints = list(s.hints), visited = list(s.visited), trails = list(s.trails),
		coins = s.coins, goals = s.goals, boots = s.boots, trail = s.trail, buddy = s.buddy,
		party = members, invites = invites, canSave = s.canSave,
	})
end

local function gates(player) -- tells the player's own game which doors are open
	local s, L = Data.get(player), live[player.UserId]
	if not s or not L then return end
	player:SetAttribute("Gate_vault", s.goals >= Config.GoalsForVault)
	player:SetAttribute("Gate_jungle", s.gates.jungle == true)
	player:SetAttribute("Gate_code", s.gates.code == true)
	player:SetAttribute("Gate_hands", L.handsUntil > os.clock())
	player:SetAttribute("Gate_goat", Data.count(s) >= Config.GoatGate)
end

local function overhead(player) -- title and score over your head
	local character, s = player.Character, Data.get(player)
	local head = character and character:FindFirstChild("Head")
	if not head or not s then return end
	local gui = head:FindFirstChild("Title")
	if not gui then
		gui = Instance.new("BillboardGui")
		gui.Name, gui.Size, gui.StudsOffset, gui.MaxDistance = "Title", UDim2.fromScale(7, 1.1), Vector3.new(0, 3.2, 0), 70
		local label = Instance.new("TextLabel")
		label.Name, label.Size, label.BackgroundTransparency, label.TextScaled = "Label", UDim2.fromScale(1, 1), 1, true
		label.FontFace = Font.fromEnum(Enum.Font.FredokaOne)
		label.TextStrokeTransparency = 0.3
		label.Parent = gui
		gui.Parent = head
	end
	local count = Data.count(s)
	local title, color = titleFor(count)
	gui.Label.Text, gui.Label.TextColor3 = `{title}  {count}/{TOTAL}`, color
end

local function looks(player) -- trail, boots, buddy
	local s, root = Data.get(player), rootOf(player)
	if not s then return end
	player:SetAttribute("Boots", s.boots)
	player:SetAttribute("Buddy", s.buddy)
	if not root then return end
	local old = root:FindFirstChild("SoccerTrail")
	if old then old:Destroy() end
	for _, t in Shop.trails do
		if t.id == s.trail then
			local trail = Instance.new("Trail")
			trail.Name = "SoccerTrail"
			for i, y in { 1.2, -2 } do
				local a = root:FindFirstChild("TrailPoint" .. i) or Instance.new("Attachment")
				a.Name, a.Position, a.Parent = "TrailPoint" .. i, Vector3.new(0, y, 0.4), root
				if i == 1 then trail.Attachment0 = a else trail.Attachment1 = a end
			end
			trail.Color = ColorSequence.new(t.a, t.b)
			trail.Transparency = NumberSequence.new(0.15, 1)
			trail.Lifetime, trail.LightEmission = 0.7, 0.4
			trail.Parent = root
		end
	end
end

local function refresh(player)
	local s = Data.get(player)
	if not s then return end
	local stats = player:FindFirstChild("leaderstats")
	if stats then stats.Found.Value, stats.Coins.Value = Data.count(s), s.coins end
	s.dirty = true
	gates(player) overhead(player)
	for _, m in Party.members(player) do push(m) end
end

---------------------------------------------------------------- finding players
local spots = {}
for _, part in workspace:WaitForChild("Spots"):GetChildren() do
	local entry = Roster.byId[part.Name]
	if entry then table.insert(spots, { entry = entry, pos = part.Position }) end
end
local inZone = {}
for _, e in Roster.list do inZone[e.zone] = (inZone[e.zone] or 0) + 1 end

local LOCKED = { -- some players are behind doors, so the door must really be open for you
	haaland = function(s) return s.goals >= Config.GoalsForVault end,
	cruyff = function(s) return s.gates.jungle end,
	maldini = function(s) return s.gates.code end,
	maradona = function(_, L) return L.handsClaim > os.clock() end,
	messi = function(s) return Data.count(s) >= Config.GoatGate end,
}

local function award(finder, entry)
	local rarity = Rarities[entry.rarity]
	for _, player in Party.members(finder) do
		local s = Data.get(player)
		if s and not s.found[entry.id] then
			s.found[entry.id] = true
			s.coins += rarity.coins
			ToClient:FireClient(player, "Found", entry.id, finder.DisplayName, player == finder)
			local here = 0
			for _, e in Roster.list do if e.zone == entry.zone and s.found[e.id] then here += 1 end end
			if here == inZone[entry.zone] and not s.zonesDone[entry.zone] then
				s.zonesDone[entry.zone] = true
				s.coins += Config.ZoneBonus
				toast(player, `{zoneById[entry.zone].emoji} You found EVERYBODY in {zoneById[entry.zone].name}! +{Config.ZoneBonus} coins`, Color3.fromRGB(255, 215, 80))
			end
			if Data.count(s) == Config.GoatGate then toast(player, "🐐 The gate on top of the GOAT Tower just opened for you!", Color3.fromRGB(255, 215, 80)) end
			if Data.count(s) == TOTAL then ToClient:FireAllClients("Announce", `🏆 {player.DisplayName} FOUND ALL {TOTAL} PLAYERS! 🏆`, Color3.fromRGB(255, 215, 80)) end
			refresh(player)
		end
	end
	if entry.rarity >= 8 then ToClient:FireAllClients("Announce", `{finder.DisplayName} found {nameOf(entry)} ({rarity.name})!`, rarity.color) end
end

---------------------------------------------------------------- buttons and doors
local buttons = {}
for _, part in CollectionService:GetTagged("Button") do
	table.insert(buttons, { part = part, pos = part.Position, radius = part.Size.Z / 2 + 1.4, group = part:GetAttribute("Group"), key = part:GetAttribute("Key") })
end
local CODE_COLORS = { "🟥", "🟦", "🟨", "🟩" }
local code = {}
do
	local rng, text = Random.new(), {}
	for i = 1, 5 do
		repeat code[i] = rng:NextInteger(1, 4) until code[i] ~= code[i - 1] -- you can't step on the same button twice in a row
		text[i] = CODE_COLORS[code[i]]
	end
	for _, board in CollectionService:GetTagged("CodeBoard") do board.SurfaceGui.TextLabel.Text = table.concat(text, " ") end
end

local function openGate(player, kind, text)
	for _, m in Party.members(player) do
		local s = Data.get(m)
		if s and not s.gates[kind] then
			s.gates[kind] = true
			toast(m, text, Color3.fromRGB(120, 255, 170))
			refresh(m)
		end
	end
end

local function press(player, button)
	local s, L = Data.get(player), live[player.UserId]
	if button.group == "jungle" and not s.gates.jungle then
		local n = 0
		for _, m in Party.members(player) do
			local ml = live[m.UserId]
			if ml then
				ml.jungle[button.key] = true
				n = 0
				for _ in ml.jungle do n += 1 end
				toast(m, `🌴 Temple button {n} of 3 pressed!`, Color3.fromRGB(255, 225, 90))
			end
		end
		if n >= 3 then openGate(player, "jungle", "🌴 The temple door is open!") end
	elseif button.group == "code" and not s.gates.code then
		if code[L.codeAt + 1] == button.key then
			L.codeAt += 1
			if L.codeAt == #code then openGate(player, "code", "🔓 Code correct! The basement door is open.")
			else toast(player, `{CODE_COLORS[button.key]} Correct! {L.codeAt} of {#code}`, Color3.fromRGB(120, 255, 170)) end
		else
			L.codeAt = code[1] == button.key and 1 or 0
			toast(player, L.codeAt == 1 and `Starting again: {CODE_COLORS[button.key]} 1 of {#code}` or "❌ Wrong color! Start the code again.", Color3.fromRGB(255, 120, 110))
		end
	elseif button.group == "hands" then
		toast(player, "✋ Keep standing here! Another player has to press the other hand.", Color3.fromRGB(255, 225, 90))
	end
end

local function hands(pressed) -- pressed[key] = list of players on that hand
	if not pressed[1] or not pressed[2] then return end
	for _, group in { pressed[1], pressed[2] } do
		for _, p in group do
			for _, m in Party.members(p) do
				local L = live[m.UserId]
				if L and L.handsUntil <= os.clock() then toast(m, `🤝 Teamwork! The door is open for {Config.CoopDoorSeconds} seconds. GO!`, Color3.fromRGB(120, 255, 170)) end
				if L then
					L.handsUntil, L.handsClaim = os.clock() + Config.CoopDoorSeconds, os.clock() + 300
					gates(m)
				end
			end
		end
	end
end

---------------------------------------------------------------- golden balls: a surprise every few minutes
local golden, goldenAt, goldenSpots = nil, os.clock() + 60, workspace:WaitForChild("GoldenBallSpots"):GetChildren()
local function dropGolden()
	local spot = goldenSpots[math.random(#goldenSpots)]
	local ball = Instance.new("Part")
	ball.Name, ball.Shape, ball.Size, ball.Anchored, ball.CanCollide = "GoldenBall", Enum.PartType.Ball, Vector3.new(4, 4, 4), true, false
	ball.Color, ball.Material, ball.Position = Color3.fromRGB(255, 200, 40), Enum.Material.Neon, spot.Position + Vector3.new(0, 3.5, 0)
	local beam = Instance.new("Part")
	beam.Name, beam.Size, beam.Anchored, beam.CanCollide, beam.CanQuery, beam.CastShadow = "Beam", Vector3.new(2.4, 60, 2.4), true, false, false, false
	beam.Color, beam.Material, beam.Transparency, beam.Position = Color3.fromRGB(255, 215, 90), Enum.Material.Neon, 0.7, ball.Position + Vector3.new(0, 30, 0)
	beam.Parent = ball
	ball.Parent = workspace
	golden = { part = ball, pos = ball.Position, ends = os.clock() + 150 }
	local z = zoneById[spot.Name]
	ToClient:FireAllClients("Announce", `⭐ A GOLDEN BALL landed in {z.emoji} {z.name}!`, Color3.fromRGB(255, 215, 80))
end
local function goldenStep(positions)
	local now = os.clock()
	if golden then
		for player, p in positions do
			if (p - golden.pos).Magnitude < 7 then
				for _, m in Party.members(player) do
					local s = Data.get(m)
					if s then s.coins += 100 toast(m, `⭐ {player.DisplayName} got the Golden Ball! +100 coins`, Color3.fromRGB(255, 215, 80)) refresh(m) end
				end
				golden.ends = 0
				break
			end
		end
		if now > golden.ends then golden.part:Destroy() golden = nil goldenAt = now + 120 end
	elseif now > goldenAt and next(positions) then dropGolden() end
end

---------------------------------------------------------------- real soccer balls on the big pitch
local goalBoxes, balls, scored = CollectionService:GetTagged("GoalBox"), {}, 0
local function newBall(home)
	local part = Instance.new("Part")
	part.Name, part.Shape, part.Size, part.Color, part.Material = "SoccerBall", Enum.PartType.Ball, Vector3.new(3, 3, 3), Color3.fromRGB(255, 255, 255), Enum.Material.SmoothPlastic
	part.CustomPhysicalProperties = PhysicalProperties.new(0.25, 0.4, 0.6)
	part.Position = home
	for _, d in { Vector3.new(1, 0, 0), Vector3.new(-1, 0, 0), Vector3.new(0, 1, 0), Vector3.new(0, -1, 0), Vector3.new(0, 0, 1), Vector3.new(0, 0, -1) } do
		local dot = Instance.new("Part")
		dot.Name, dot.Shape, dot.Size, dot.Color, dot.CanCollide, dot.Massless, dot.CanTouch = "Dot", Enum.PartType.Ball, Vector3.new(1, 1, 1), Color3.fromRGB(25, 25, 30), false, true, false
		dot.Position = home + d * 1.08
		local weld = Instance.new("WeldConstraint")
		weld.Part0, weld.Part1, weld.Parent = part, dot, dot
		dot.Parent = part
	end
	part.Parent = workspace
	part:SetNetworkOwner(nil)
	local ball = { part = part, home = home, kicker = nil, last = 0 }
	part.Touched:Connect(function(hit)
		local player = Players:GetPlayerFromCharacter(hit.Parent)
		local root = player and rootOf(player)
		if not root or os.clock() - ball.last < 0.35 then return end
		ball.last, ball.kicker = os.clock(), player
		local look = root.CFrame.LookVector
		part.AssemblyLinearVelocity = Vector3.new(look.X * 68, 24, look.Z * 68)
	end)
	table.insert(balls, ball)
end
for _, z in { -14, 0, 14 } do newBall(Vector3.new(z == 0 and 24 or -16, 3, z)) end
local function resetBall(ball)
	ball.part.AssemblyLinearVelocity, ball.part.AssemblyAngularVelocity = Vector3.zero, Vector3.zero
	ball.part.CFrame, ball.kicker = CFrame.new(ball.home), nil
end
local function ballStep()
	for _, ball in balls do
		local p = ball.part.Position
		for _, box in goalBoxes do
			local d = p - box.Position
			if math.abs(d.X) < box.Size.X / 2 and math.abs(d.Y) < box.Size.Y / 2 + 1 and math.abs(d.Z) < box.Size.Z / 2 then
				local kicker = ball.kicker
				if kicker and kicker.Parent then
					scored += 1
					for _, m in Party.members(kicker) do
						local s = Data.get(m)
						if s then
							s.goals += 1
							s.coins += Config.GoalCoins
							local left = Config.GoalsForVault - s.goals
							toast(m, `⚽ GOOOAL by {kicker.DisplayName}! +{Config.GoalCoins} coins` .. (left > 0 and `. {left} more to open the Goal Vault` or left == 0 and ". THE GOAL VAULT IS OPEN!" or ""), Color3.fromRGB(255, 255, 255))
							refresh(m)
						end
					end
					for _, sign in CollectionService:GetTagged("Scoreboard") do sign.SurfaceGui.TextLabel.Text = `GOALS TODAY: {scored}` end
				end
				resetBall(ball)
				break
			end
		end
		if math.abs(p.X) > 84 or math.abs(p.Z) > 54 or p.Y < -5 or p.Y > 80 then resetBall(ball) end
	end
end

---------------------------------------------------------------- the main loop, a few times every second
local function step()
	local positions, pressed = {}, {}
	for _, player in Players:GetPlayers() do
		local s, L, root = Data.get(player), live[player.UserId], rootOf(player)
		if s and L and root then
			local p = root.Position
			local feet = p - Vector3.new(0, 3, 0)
			positions[player] = p
			local zone = zoneAt(p)
			if zone and not s.visited[zone.id] then
				s.visited[zone.id] = true
				toast(player, `{zone.emoji} New place: {zone.name}! It's on your map now.`, zone.color)
				refresh(player)
			end
			for _, spot in spots do
				local d = feet - spot.pos
				if not s.found[spot.entry.id] and d.X * d.X + d.Z * d.Z < 14.4 and math.abs(d.Y) < 4.5 then
					local lock = LOCKED[spot.entry.id]
					if not lock or lock(s, L) then award(player, spot.entry) end
				end
			end
			local on
			for _, b in buttons do
				local d = feet - b.pos
				if d.X * d.X + d.Z * d.Z < b.radius * b.radius and math.abs(d.Y) < 3.5 then on = b end
			end
			if on and on.group == "hands" then
				pressed[on.key] = pressed[on.key] or {}
				table.insert(pressed[on.key], player)
			end
			if on and L.on ~= on then press(player, on) end
			L.on = on
			if player:GetAttribute("Gate_hands") and L.handsUntil <= os.clock() then gates(player) end
		end
	end
	hands(pressed)
	goldenStep(positions)
end

---------------------------------------------------------------- what players can ask for
local function byId(id) return type(id) == "number" and Players:GetPlayerByUserId(id) or nil end
local function remember(party) -- so the same team comes back together next time
	for _, m in party do
		local s = Data.get(m)
		if s then
			s.mates = {}
			for _, other in party do if other ~= m then s.mates[tostring(other.UserId)] = true end end
			s.dirty = true
		end
	end
end
local function moveTo(player, cf)
	local character = player.Character
	if rootOf(player) then
		character:PivotTo(cf)
		ToClient:FireClient(player, "Moved")
	end
end
local ask = {}
function ask.Ready(player) looks(player) gates(player) push(player) end
function ask.Invite(player, id)
	local to = byId(id)
	if not to then return end
	local ok, why = Party.invite(player, to)
	if not ok then return toast(player, why) end
	toast(player, `Invite sent to {to.DisplayName}!`, Color3.fromRGB(120, 255, 170))
	ToClient:FireClient(to, "Invite", player.UserId, player.DisplayName)
	push(to)
end
function ask.Accept(player, id)
	if type(id) ~= "number" then return end
	local old = Party.members(player)
	local ok, why = Party.accept(player, id)
	if not ok then push(player) return toast(player, why) end
	for _, m in old do if m ~= player then push(m) end end
	local party = Party.members(player)
	remember(party)
	for _, m in party do
		toast(m, `🤝 {player.DisplayName} joined your party! You share every find now.`, Color3.fromRGB(120, 255, 170))
		push(m)
	end
end
function ask.Decline(player, id)
	if type(id) ~= "number" then return end
	Party.decline(player, id)
	push(player)
	local from = byId(id)
	if from then toast(from, `{player.DisplayName} said not now.`) end
end
function ask.Leave(player)
	local rest = Party.leave(player)
	local s = Data.get(player)
	if s then s.mates = {} s.dirty = true end
	remember(rest)
	for _, m in rest do toast(m, `{player.DisplayName} left the party.`) push(m) end
	push(player)
end
function ask.GoTo(player, id) -- jump to your partner
	local friend = byId(id)
	local root = friend and rootOf(friend)
	if not root or not Party.together(player, friend) then return end
	moveTo(player, CFrame.new(root.Position + Vector3.new(0, 1.5, 0)))
end
function ask.Travel(player, zoneId)
	local s, z = Data.get(player), type(zoneId) == "string" and zoneById[zoneId]
	if s and z and s.visited[z.id] then moveTo(player, CFrame.new(z.spawn)) end
end
function ask.Hint(player, id)
	local s, entry = Data.get(player), type(id) == "string" and Roster.byId[id]
	if not s or not entry or s.hints[id] then return end
	local price = Rarities[entry.rarity].hintCost
	if s.coins < price then return toast(player, `You need {price - s.coins} more coins for this hint`, Color3.fromRGB(255, 120, 110)) end
	s.coins -= price
	s.hints[id] = true
	refresh(player)
end
function ask.Boots(player)
	local s = Data.get(player)
	local price = s and Shop.boots[s.boots + 1]
	if not price then return end
	if s.coins < price then return toast(player, `You need {price - s.coins} more coins`, Color3.fromRGB(255, 120, 110)) end
	s.coins -= price
	s.boots += 1
	toast(player, `👟 Speed Boots level {s.boots}!`, Color3.fromRGB(120, 255, 170))
	looks(player) refresh(player)
end
function ask.Trail(player, id)
	local s = Data.get(player)
	if not s then return end
	for _, t in Shop.trails do
		if t.id == id then
			if s.trails[id] then s.trail = s.trail ~= id and id or nil -- on / off
			elseif s.coins >= t.price then
				s.coins -= t.price
				s.trails[id], s.trail = true, id
			else return toast(player, `You need {t.price - s.coins} more coins`, Color3.fromRGB(255, 120, 110)) end
			looks(player) refresh(player)
		end
	end
end
function ask.Buddy(player, id)
	local s = Data.get(player)
	if not s then return end
	if id == s.buddy then s.buddy = nil elseif type(id) == "string" and s.found[id] then s.buddy = id else return end
	looks(player) refresh(player)
end
ToServer.OnServerEvent:Connect(function(player, what, value)
	local L = live[player.UserId]
	local now = os.clock()
	if not L or type(what) ~= "string" or not ask[what] then return end
	if now - L.askAt > 1 then L.askAt, L.asks = now, 0 end -- nobody needs more than 15 requests a second
	L.asks += 1
	if L.asks <= 15 and Data.get(player) then ask[what](player, value) end
end)

---------------------------------------------------------------- joining and leaving
local PhysicsService = game:GetService("PhysicsService")
PhysicsService:RegisterCollisionGroup("Friends") -- players walk through each other, so nobody gets pushed off a tiny platform
PhysicsService:CollisionGroupSetCollidable("Friends", "Friends", false)
local function ghost(part) if part:IsA("BasePart") then part.CollisionGroup = "Friends" end end
local function dress(player, character)
	for _, part in character:GetDescendants() do ghost(part) end
	character.DescendantAdded:Connect(ghost)
	character:WaitForChild("HumanoidRootPart", 10)
	character:WaitForChild("Head", 10)
	looks(player) overhead(player)
end
local function added(player)
	if live[player.UserId] then return end
	live[player.UserId] = { jungle = {}, codeAt = 0, handsUntil = 0, handsClaim = 0, askAt = 0, asks = 0, on = nil }
	local stats = Instance.new("Folder")
	stats.Name = "leaderstats"
	for _, n in { "Found", "Coins" } do local v = Instance.new("IntValue") v.Name, v.Parent = n, stats end
	stats.Parent = player
	player.CharacterAdded:Connect(function(character) dress(player, character) end)
	if player.Character then task.spawn(dress, player, player.Character) end
	local s = Data.load(player)
	if not player.Parent then return end
	refresh(player)
	s.dirty = false
	looks(player)
	-- were you on a team last time? then you are again
	for _, other in Players:GetPlayers() do
		local os_ = other ~= player and Data.get(other)
		if os_ and s.mates[tostring(other.UserId)] and os_.mates[tostring(player.UserId)] and Party.join(player, other) then
			for _, m in Party.members(player) do toast(m, `🤝 {player.DisplayName} is back! Your team is together again.`, Color3.fromRGB(120, 255, 170)) push(m) end
			break
		end
	end
	push(player)
end
Players.PlayerAdded:Connect(added)
for _, player in Players:GetPlayers() do task.spawn(added, player) end
Players.PlayerRemoving:Connect(function(player)
	local rest = Party.members(player)
	Party.forget(player)
	for _, m in rest do if m ~= player then toast(m, `{player.DisplayName} left the game.`) push(m) end end
	Data.save(player)
	Data.sessions[player.UserId], live[player.UserId] = nil, nil
end)
game:BindToClose(function() -- the server is shutting down: save everybody first
	local waiting = 0
	for _, player in Players:GetPlayers() do
		waiting += 1
		task.spawn(function() Data.save(player) waiting -= 1 end)
	end
	local start = os.clock()
	while waiting > 0 and os.clock() - start < 25 do task.wait(0.1) end
end)
task.spawn(function()
	while true do
		task.wait(45)
		for _, player in Players:GetPlayers() do
			local s = Data.get(player)
			if s and s.dirty then task.spawn(Data.save, player) end
		end
	end
end)

---------------------------------------------------------------- water in the sea (real water you can swim in)
for _, tag in { "WaterFill", "WaterCarve" } do -- fill the sea first, then take the water out of the ship and the hidden cave
	for _, part in CollectionService:GetTagged(tag) do
		workspace.Terrain:FillBlock(part.CFrame, part.Size, tag == "WaterFill" and Enum.Material.Water or Enum.Material.Air)
		part:Destroy()
	end
end

local clock = 0
RunService.Heartbeat:Connect(function(dt)
	ballStep()
	clock += dt
	if clock >= 0.15 then clock = 0 step() end
end)
