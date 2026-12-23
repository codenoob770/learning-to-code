-- Plays the real game with pretend players and checks that everything works.   lune run tools/test/play.luau
local Fake = require("./fake_roblox")
local fs, serde, roblox, process = require("@lune/fs"), require("@lune/serde"), require("@lune/roblox"), require("@lune/process")
local V, CF, Instance = roblox.Vector3.new, roblox.CFrame.new, roblox.Instance
local place = fs.readFile("FindTheSoccerPlayers.rbxl")
local started = os.clock()

---------------------------------------------------------------- the pretend internet between the server and the players
local server, people, passed, failed = nil, {}, 0, 0
local log = {} -- log[UserId] = list of messages the server sent
local function check(name, ok, detail)
	if ok then passed += 1 else failed += 1 print("  FAILED: " .. name .. (detail ~= nil and "  -> " .. tostring(detail) or "")) end
end
roblox.implementMethod("RemoteEvent", "FireServer", function(self, ...)
	local args = table.pack(...)
	for _, p in people do
		if p.toServer == self then Fake.task.defer(function() if p.onServer.Parent then Fake.signal(server.remotes.ToServer, "OnServerEvent"):Fire(p.onServer, table.unpack(args, 1, args.n)) end end) end
	end
end)
local function send(p, ...)
	local args = table.pack(...)
	table.insert(log[p.id], args)
	Fake.task.defer(function()
		if args[1] == "Moved" then p.character:PivotTo(p.onServer.Character.HumanoidRootPart.CFrame) end
		if p.toClient then Fake.signal(p.toClient, "OnClientEvent"):Fire(table.unpack(args, 1, args.n)) end
	end)
end
roblox.implementMethod("RemoteEvent", "FireClient", function(self, player, ...) for _, p in people do if p.onServer == player then send(p, ...) end end end)
roblox.implementMethod("RemoteEvent", "FireAllClients", function(self, ...) for _, p in people do send(p, ...) end end)

local function startServer()
	server = Fake.world(place)
	server.remotes = server.game:GetService("ReplicatedStorage").Remotes
	server.players = server.game:GetService("Players")
	server.start(server.game:GetService("ServerScriptService").Main)
end
local function newPlayer(world, id, name)
	local pl = Instance.new("Player")
	pl.Name, pl.UserId, pl.DisplayName = name:lower() .. "_123", id, name
	return pl
end
local function tick(times, dt)
	for _ = 1, times or 1 do
		for _, p in people do -- players move on their own device, everybody else sees it
			local at = p.character.HumanoidRootPart.CFrame
			if p.onServer.Character then p.onServer.Character:PivotTo(at) end
			for _, q in people do local seen = q ~= p and q.sees[p.id] if seen then seen.Character:PivotTo(at) end end
			for _, q in people do
				local seen = q.sees[p.id]
				if seen then
					local attrs = p.onServer:GetAttributes()
					for _, k in { "Gate_vault", "Gate_jungle", "Gate_code", "Gate_hands", "Gate_goat", "Boots", "Buddy" } do
						if seen:GetAttribute(k) ~= attrs[k] then seen:SetAttribute(k, attrs[k]) Fake.signal(seen, "AttributeChanged"):Fire(k) end
					end
				end
			end
		end
		dt = dt or 0.16
		Fake.signal(server.game:GetService("RunService"), "Heartbeat"):Fire(dt)
		for _, p in people do
			local rs = p.world.game:GetService("RunService")
			Fake.signal(rs, "RenderStepped"):Fire(dt)
			Fake.signal(rs, "Heartbeat"):Fire(dt)
		end
		Fake.advance(dt)
	end
end
local function join(id, name, phone)
	local p = { id = id, name = name, sees = {}, world = Fake.world(place) }
	log[id] = {}
	p.world.players = p.world.game:GetService("Players")
	local remotes = p.world.game:GetService("ReplicatedStorage").Remotes
	p.toServer, p.toClient = remotes.ToServer, remotes.ToClient
	local home = V(0, 4, 24)
	p.onServer = newPlayer(server, id, name)
	p.onServer.Character = Fake.character(server, name, home)
	for _, q in people do -- everybody sees the new player, and the new player sees everybody
		local a, b = newPlayer(q.world, id, name), newPlayer(p.world, q.id, q.name)
		a.Character, b.Character = Fake.character(q.world, name, home), Fake.character(p.world, q.name, home)
		a.Parent, b.Parent = q.world.players, p.world.players
		q.sees[id], p.sees[q.id] = a, b
		Fake.signal(q.world.players, "PlayerAdded"):Fire(a)
	end
	local me = newPlayer(p.world, id, name)
	me.Character = Fake.character(p.world, name, home)
	Instance.new("PlayerGui").Parent = me
	me.Parent = p.world.players
	p.world.players.LocalPlayer, p.me, p.character, p.sees[id] = me, me, me.Character, me
	p.gui = me.PlayerGui
	local cam = Instance.new("Camera")
	cam.ViewportSize = phone and roblox.Vector2.new(812, 375) or roblox.Vector2.new(1280, 720)
	cam.CFrame = CF(0, 20, 60) cam.Parent = p.world.workspace
	p.world.workspace.CurrentCamera = cam
	table.insert(people, p)
	p.onServer.Parent = server.players
	Fake.signal(server.players, "PlayerAdded"):Fire(p.onServer)
	p.world.start(p.world.game:GetService("StarterPlayer").StarterPlayerScripts.Main)
	tick(6)
	return p
end
local function leave(p)
	table.remove(people, table.find(people, p))
	Fake.signal(server.players, "PlayerRemoving"):Fire(p.onServer)
	p.onServer.Parent = nil
	for _, q in people do local seen = q.sees[p.id] seen.Parent = nil Fake.signal(q.world.players, "PlayerRemoving"):Fire(seen) q.sees[p.id] = nil end
	tick(3)
end
local function go(p, position) p.character:PivotTo(CF(position)) p.world.workspace.CurrentCamera.CFrame = CF(position + V(0, 6, 14)) end
local function find(p, text, root) -- a button on the screen by its text
	for _, d in (root or p.gui):GetDescendants() do
		if d.ClassName == "TextButton" and not d:FindFirstChildWhichIsA("TextButton", true) then for _, l in d:GetDescendants() do if l.ClassName == "TextLabel" and l.Text == text then return d end end end
	end
	return nil
end
local function visible(o) while o and o.ClassName ~= "PlayerGui" do if (o:IsA("GuiObject") and not o.Visible) or (o.ClassName == "ScreenGui" and not o.Enabled) then return false end o = o.Parent end return true end
local function press(p, text, root)
	local b = find(p, text, root)
	check(`{p.name} can press "{text}"`, b ~= nil and visible(b))
	if b then Fake.signal(b, "Activated"):Fire() tick(2) end
end
local function click(p, b, what) -- press without checking that it can be seen
	if type(b) == "string" then b, what = find(p, b), b end
	if not b then
		for i, e in Fake.errors do if i <= 4 then print("SCRIPT ERROR: " .. e) end end
		error("no button: " .. tostring(what))
	end
	Fake.signal(b, "Activated"):Fire()
end
local function got(p, word) for _, m in log[p.id] do if type(m[2]) == "string" and m[2]:find(word, 1, true) then return true end end return false end
local function state(p) for i = #log[p.id], 1, -1 do if log[p.id][i][1] == "State" then return log[p.id][i][2] end end return nil end
local function has(p, id) return table.find(state(p).found, id) ~= nil end
local function screenshot(p, name) -- saves the screen as data so tools/ui.mjs can draw it
	local list = { "Position", "Size", "AnchorPoint", "BackgroundColor3", "BackgroundTransparency", "Text", "TextColor3", "TextXAlignment", "TextYAlignment", "TextWrapped", "TextTransparency", "Rotation", "ZIndex", "LayoutOrder", "ClipsDescendants", "CanvasSize", "CanvasPosition", "ImageColor3", "ImageTransparency", "CornerRadius", "Color", "Thickness", "Transparency", "Scale", "MaxTextSize", "Padding", "PaddingTop", "HorizontalAlignment", "SortOrder", "DisplayOrder", "IgnoreGuiInset" }
	local function plain(v)
		local t = typeof(v)
		if t == "UDim2" then return { v.X.Scale, v.X.Offset, v.Y.Scale, v.Y.Offset } elseif t == "Color3" then return "#" .. v:ToHex() elseif t == "UDim" then return { v.Scale, v.Offset } elseif t == "Vector2" then return { v.X, v.Y }
		elseif t == "EnumItem" then return v.Name elseif t == "ColorSequence" then local o = {} for _, k in v.Keypoints do table.insert(o, { k.Time, "#" .. k.Value:ToHex() }) end return o elseif t == "number" or t == "string" or t == "boolean" then return v end
		return nil
	end
	local function dump(o)
		if o:IsA("GuiObject") and not o.Visible then return nil end
		local out = { class = o.ClassName, name = o.Name, kids = {} }
		for _, k in list do local ok, v = pcall(function() return o[k] end) if ok then out[k] = plain(v) end end
		if o.ClassName == "ViewportFrame" then
			local m, c = o:FindFirstChildOfClass("Model"), o:FindFirstChildOfClass("Camera")
			out.model, out.bust, out.turn = m.Name, c.CFrame.Z < 12, { m.PrimaryPart.CFrame:GetComponents() }
			return out
		end
		for _, c in o:GetChildren() do local d = dump(c) if d then table.insert(out.kids, d) end end
		return out
	end
	local guis = {}
	for _, g in p.gui:GetChildren() do if g.Enabled then table.insert(guis, dump(g)) end end
	fs.writeDir("build/ui")
	fs.writeFile(`build/ui/{name}.json`, serde.encode("json", guis))
end

---------------------------------------------------------------- the story
startServer()
tick(3)
local Roster = server.require(server.game:GetService("ReplicatedStorage").Shared.Roster)
local Rarities = server.require(server.game:GetService("ReplicatedStorage").Shared.Rarities)
local Zones = server.require(server.game:GetService("ReplicatedStorage").Shared.Zones)
local spot = {}
for _, s in server.workspace.Spots:GetChildren() do spot[s.Name] = s.CFrame.Position end
local function visit(p, id) go(p, spot[id] + V(0, 3, 0)) tick(2) end
local LOCKED = { haaland = true, cruyff = true, maldini = true, maradona = true, messi = true }

local ana, zoe, sam = join(101, "Ana"), join(102, "Zoe", true), join(103, "Sam")
check("everybody starts with nothing", state(ana) and #state(ana).found == 0 and state(ana).coins == 0)
check("saving works", state(ana).canSave == true)
screenshot(ana, "title")
click(ana, "🤝 CO-OP") tick(2)
check("CO-OP opens the party menu", visible(ana.gui.Windows.Root["🤝 CO-OP"]))
press(zoe, "SOLO") press(sam, "SOLO")
local rowButton
for _, b in ana.gui.Windows.Root["🤝 CO-OP"]:GetDescendants() do if b.ClassName == "TextLabel" and b.Text == "Zoe" then rowButton = find(ana, "INVITE", b.Parent) end end
check("Zoe is in the invite list", rowButton ~= nil)
screenshot(ana, "party_empty")
click(ana, rowButton, "INVITE") tick(3)
screenshot(zoe, "invite")
press(zoe, "JOIN", zoe.gui.Popups)
check("they are a party", #state(ana).party == 1 and state(ana).party[1].id == 102 and #state(zoe).party == 1 and #state(sam).party == 0)
screenshot(ana, "party")
press(ana, "X", ana.gui.Windows.Root["🤝 CO-OP"])

-- finding together
visit(ana, "grealish")
check("Ana found Grealish", has(ana, "grealish"))
check("Zoe got him too", has(zoe, "grealish"))
check("Sam did not", not has(sam, "grealish"))
check("same coins", state(ana).coins == Rarities[1].coins and state(zoe).coins == state(ana).coins)
tick(3)
screenshot(ana, "found") screenshot(zoe, "partner_found")
check("players do not bump into each other", ana.onServer.Character.HumanoidRootPart.CollisionGroup == "Friends")
local before = state(ana).coins
go(ana, V(0, 4, 40)) tick(2) visit(ana, "grealish")
check("no coins twice", state(ana).coins == before)
visit(zoe, "pickford")
check("it works the other way round", has(ana, "pickford") and has(zoe, "pickford"))
visit(sam, "pickford")
check("Sam finds alone", has(sam, "pickford") and #state(sam).found == 1)

-- locked doors
for id in LOCKED do visit(ana, id) check(id .. " is locked at first", not has(ana, id)) end
local CS = server.game:GetService("CollectionService")
local box = CS:GetTagged("GoalBox")[1]
go(ana, V(0, 4, 24)) tick(1)
local ball = server.workspace.SoccerBall
for goal = 1, 5 do
	Fake.signal(ball, "Touched"):Fire(ana.onServer.Character.HumanoidRootPart)
	check("a kick moves the ball", ball.AssemblyLinearVelocity.Magnitude > 50)
	ball.CFrame = CF(box.CFrame.Position) tick(3)
	check("goal " .. goal, state(ana).goals == goal and state(zoe).goals == goal, state(ana).goals)
	check("the ball comes back", (ball.CFrame.Position - box.CFrame.Position).Magnitude > 20)
end
local vault
for _, g in ana.world.game:GetService("CollectionService"):GetTagged("Gate") do if g:GetAttribute("Kind") == "vault" then vault = g end end
check("the vault opened on Ana's screen", vault.CanCollide == false)
visit(zoe, "haaland") check("Haaland after 5 goals, for both", has(ana, "haaland") and has(zoe, "haaland"))
local pads = { jungle = {}, code = {}, hands = {} }
for _, b in CS:GetTagged("Button") do pads[b:GetAttribute("Group")][b:GetAttribute("Key")] = b.CFrame.Position + V(0, 3.2, 0) end
go(ana, pads.jungle[1]) tick(2) go(zoe, pads.jungle[2]) tick(2) go(ana, pads.jungle[3]) tick(2)
check("jungle buttons work as a team", ana.onServer:GetAttribute("Gate_jungle") and zoe.onServer:GetAttribute("Gate_jungle") and not sam.onServer:GetAttribute("Gate_jungle"))
visit(ana, "cruyff") check("Cruyff", has(ana, "cruyff") and has(zoe, "cruyff"))
local code, colors = {}, { ["🟥"] = 1, ["🟦"] = 2, ["🟨"] = 3, ["🟩"] = 4 }
for word in CS:GetTagged("CodeBoard")[1].SurfaceGui.TextLabel.Text:gmatch("%S+") do table.insert(code, colors[word]) end
check("the code board shows 5 colors", #code == 5)
local off = pads.code[1] + V(0, 30, 0)
local function step(k) go(ana, off) tick(2) go(ana, pads.code[k]) tick(2) end
step(code[1]) step(code[2]) step(code[1] ~= code[3] and code[1] or (code[3] % 4) + 1)
check("a wrong color does not open it", not ana.onServer:GetAttribute("Gate_code"))
go(ana, off) tick(2) step(code[1] == 1 and 2 or 1)
for _, k in code do step(k) end
check("the right code opens it", ana.onServer:GetAttribute("Gate_code") == true)
visit(ana, "maldini") check("Maldini", has(ana, "maldini"))
go(ana, pads.hands[1]) go(zoe, V(0, 4, 24)) tick(4)
check("one hand is not enough", not ana.onServer:GetAttribute("Gate_hands"))
go(zoe, pads.hands[2]) tick(3)
check("two hands open the door", ana.onServer:GetAttribute("Gate_hands") and zoe.onServer:GetAttribute("Gate_hands"))
go(zoe, V(0, 4, 24)) tick(60, 0.5)
check("the door closes again", not ana.onServer:GetAttribute("Gate_hands"))
visit(zoe, "maradona") check("Maradona needs teamwork", has(ana, "maradona") and has(zoe, "maradona"))

-- the menus
click(ana, "BOOK") tick(16)
screenshot(ana, "book")
local bookWindow = ana.gui.Windows.Root["📖 STICKER BOOK"]
click(ana, bookWindow:FindFirstChild("messi", true), "sticker") tick(2) screenshot(ana, "book_messi") click(zoe, "BOOK") tick(16) screenshot(zoe, "phone_book") press(zoe, "X", zoe.gui.Windows.Root["📖 STICKER BOOK"])
before = state(ana).coins
if before >= 400 then press(ana, "💡 HINT: 400 coins", bookWindow) check("a hint costs coins", state(ana).coins == before - 400 and table.find(state(ana).hints, "messi") ~= nil) end
screenshot(ana, "book_hint")
click(ana, bookWindow:FindFirstChild("grealish", true), "sticker") tick(2)
press(ana, "MAKE MY BUDDY", bookWindow) check("Grealish is Ana's buddy", ana.onServer:GetAttribute("Buddy") == "grealish") tick(3)
press(ana, "BY PLACE", bookWindow) tick(10) screenshot(ana, "book_places")
press(ana, "ONLY MISSING", bookWindow) tick(6)
press(ana, "X", bookWindow)
click(ana, "MAP") tick(3) screenshot(ana, "map")
local mapWindow = ana.gui.Windows.Root["🗺️ MAP"]
click(ana, "Goal City") tick(2)
check("no travel to a place you never saw", (ana.character.HumanoidRootPart.CFrame.Position - V(0, 4, -224)).Magnitude > 50)
go(ana, V(0, 4, -224)) tick(3) check("Goal City is on the map now", table.find(state(ana).visited, "city") ~= nil)
go(ana, V(0, 4, 24)) tick(3)
if not visible(mapWindow) then click(ana, "MAP") tick(2) end
press(ana, "Goal City", mapWindow) tick(2)
check("fast travel works", (ana.character.HumanoidRootPart.CFrame.Position - V(0, 4, -224)).Magnitude < 3, ana.character.HumanoidRootPart.CFrame.Position)
press(ana, "GO", ana.gui.Hud) tick(2)
check("jump to your partner", (ana.character.HumanoidRootPart.CFrame.Position - zoe.character.HumanoidRootPart.CFrame.Position).Magnitude < 4)
click(ana, "SHOP") tick(2) screenshot(ana, "shop")
local shopWindow = ana.gui.Windows.Root["👟 SHOP"]
before = state(ana).coins
press(ana, "💰 150", shopWindow) check("boots", state(ana).boots == 1 and state(ana).coins == before - 150, state(ana).boots)
press(ana, "💰 100", shopWindow) check("trail", state(ana).trail == "grass" and ana.onServer.Character.HumanoidRootPart:FindFirstChild("SoccerTrail") ~= nil)
press(ana, "X", shopWindow)
press(zoe, "📡 RADAR", zoe.gui.Hud) screenshot(zoe, "phone_hud") press(ana, "📡 RADAR", ana.gui.Hud) screenshot(ana, "hud")

-- things in the world, on the player's own device
local function where(p) return p.character.HumanoidRootPart.CFrame.Position end
local AC = ana.world.game:GetService("CollectionService")
go(ana, V(0, 3.1, 24)) tick(12)
check("standing somewhere safe", (where(ana) - V(0, 4, 24)).Magnitude < 2)
local lava, bounce, portal, blink, rest
for _, k in AC:GetTagged("Kill") do if k.Name ~= "Spinner" and k.Size.X > 30 and not lava then lava = k end end
go(ana, lava.CFrame.Position + V(0, lava.Size.Y / 2 + 2.9, 0)) tick(1)
check("lava sends you back", (where(ana) - V(0, 4, 24)).Magnitude < 5, `{where(ana)} from {lava.Parent.Name}`)
for _, b in AC:GetTagged("Bounce") do bounce = b end
tick(10) go(ana, bounce.CFrame.Position + V(0, bounce.Size.X / 2 + 3, 0)) tick(1, 0.03) tick(1, 0.02)
check("bounce pads bounce", ana.character.HumanoidRootPart.AssemblyLinearVelocity.Y >= bounce:GetAttribute("Power"), ana.character.HumanoidRootPart.AssemblyLinearVelocity)
ana.character.HumanoidRootPart.AssemblyLinearVelocity = V(0, 0, 0)
for _, b in AC:GetTagged("Vanish") do blink = b end
tick(10) go(ana, blink.CFrame.Position + V(0, (blink.Shape.Name == "Cylinder" and blink.Size.X or blink.Size.Y) / 2 + 3, 0)) tick(1) check("vanishing block still there", blink.CanCollide) tick(8) check("then it is gone", not blink.CanCollide) go(ana, V(0, 4, 24)) tick(14) check("and it comes back", blink.CanCollide)
for _, b in AC:GetTagged("Teleport") do
	go(ana, b.CFrame.Position + V(0, 3.2, 0)) tick(1)
	check("portal goes where it says", (where(ana) - b:GetAttribute("To") - V(0, 3.5, 0)).Magnitude < 2, where(ana)) tick(14)
end
go(ana, V(0, 904, 0)) tick(4) check("moon gravity", ana.world.workspace.Gravity == 60)
go(ana, V(300, 760, 300)) tick(1) check("falling off the moon puts you back", where(ana).Y > 880, where(ana))
go(ana, V(0, 4, 24)) tick(4) check("back on earth", where(ana).Y < 10 and ana.world.workspace.Gravity > 190)
go(ana, V(0, -300, 0)) tick(1) check("falling out of the world", where(ana).Y > 0)
for _, b in AC:GetTagged("Checkpoint") do if not rest or b.CFrame.Y > rest.CFrame.Y then rest = b end end
tick(8) go(ana, rest.CFrame.Position + V(0, rest.Size.Y / 2 + 3, 0)) tick(4)
local flag = where(ana)
go(ana, V(-150, 5, -112)) tick(2)
press(ana, "🚩 BACK TO CHECKPOINT", ana.gui.Hud) check("back to the checkpoint", (where(ana) - flag).Magnitude < 2)
for _, k in AC:GetTagged("Spin") do if (k.CFrame.Position - where(ana)).Magnitude < 200 then rest = k end end

-- golden ball
go(ana, V(0, 4, 24)) go(zoe, V(0, 4, 24)) go(sam, V(0, 4, 24)) tick(2)
local golden
for _ = 1, 400 do tick(1, 0.5) golden = server.workspace:FindFirstChild("GoldenBall") if golden then break end end
check("a golden ball falls", golden ~= nil and got(sam, "GOLDEN BALL"))
before = state(zoe).coins
go(ana, golden.CFrame.Position) tick(3)
check("golden ball pays the whole party", state(zoe).coins == before + 100 and server.workspace:FindFirstChild("GoldenBall") == nil)

-- everybody!
local list = table.clone(Roster.list)
table.sort(list, function(a, b) return a.rarity < b.rarity end)
for i, e in list do
	if e.id ~= "messi" and not has(ana, e.id) then visit(i % 2 == 0 and ana or zoe, e.id) check("found " .. e.id, has(ana, e.id) and has(zoe, e.id)) end
	if e.id == "messi" then continue end
	local p = i % 2 == 0 and ana or zoe -- lava or a fall must never pull you away from a hiding spot
	go(p, spot[e.id] + V(0, 3.05, 0)) tick(9)
	check("you can stand next to " .. e.id, (p.character.HumanoidRootPart.CFrame.Position - spot[e.id]).Magnitude < 4, p.character.HumanoidRootPart.CFrame.Position)
end
check("99 found", #state(ana).found == 99, #state(ana).found)
screenshot(zoe, "found_rare")
visit(zoe, "messi")
check("MESSI, and all 100 for both", has(ana, "messi") and #state(ana).found == 100 and #state(zoe).found == 100)
tick(1)
check("Sam still has only his own", #state(sam).found < 6, #state(sam).found)
check("everybody hears about it", got(sam, "FOUND ALL 100"))
check("title on the head", ana.onServer.Character.Head.Title.Label.Text:find("THE GOAT") ~= nil)
check("scoreboard list", ana.onServer.leaderstats.Found.Value == 100)
tick(60)
for _ = 1, 400 do tick(1, 1.5) local c = zoe.gui.Popups.Root:FindFirstChildWhichIsA("ViewportFrame", true) if c and c:FindFirstChild("messi") then break end end
tick(2) screenshot(zoe, "found_messi")
click(ana, "BOOK") tick(16) screenshot(ana, "book_full") press(ana, "X", bookWindow)

-- leaving, saving and coming back
local coins = state(ana).coins
leave(ana) leave(zoe) leave(sam)
startServer() tick(3)
ana = join(101, "Ana")
check("progress is saved", #state(ana).found == 100 and state(ana).coins == coins and state(ana).boots == 1 and state(ana).trail == "grass" and state(ana).buddy == "grealish")
zoe = join(102, "Zoe") tick(3)
check("the team is back together by itself", #state(ana).party == 1 and #state(zoe).party == 1)
sam = join(103, "Sam")
check("Sam is not on the team", #state(sam).party == 0)
click(ana, "SOLO") tick(2) click(ana, "CO-OP") tick(2)
press(ana, "LEAVE PARTY") check("leaving the party", #state(ana).party == 0 and #state(zoe).party == 0)

-- naughty or broken messages must not break anything
local bad = Fake.signal(server.remotes.ToServer, "OnServerEvent")
for _, m in { { "Buddy", "nobody" }, { "Travel", 5 }, { "Travel", "mars" }, { "Hint", {} }, { "Invite", "x" }, { "Accept", 999 }, { "Accept" }, { "GoTo", 103 }, { "Trail", "x" }, { 5 }, { "Nope" }, {}, { "Decline", "a" } } do bad:Fire(sam.onServer, m[1], m[2]) tick(1, 0.3) end
before = #state(sam).found
bad:Fire(sam.onServer, "Buddy", "messi") check("you cannot get a buddy you never found", sam.onServer:GetAttribute("Buddy") == nil)

-- the save system is down when somebody joins: nothing may get lost
leave(ana)
Fake.storeBroken = true
ana = join(101, "Ana") tick(40)
check("she can still play", state(ana) ~= nil and state(ana).canSave == false)
go(sam, V(0, 4, 24)) visit(ana, "grealish") check("and find people", has(ana, "grealish"))
Fake.storeBroken = false
leave(ana)
ana = join(101, "Ana")
check("nothing was lost", #state(ana).found == 100 and state(ana).coins >= coins, #state(ana).found)
local wait = Fake.now
Fake.task.spawn(Fake.closing) tick(3)
startServer()
people = {}
Fake.storeBroken = "unpublished"
startServer() tick(2)
local solo = join(-1, "Studio")
check("works in Studio before publishing", state(solo) ~= nil and state(solo).canSave == false) screenshot(solo, "studio")

for i, e in Fake.errors do if i <= 6 then print("SCRIPT ERROR: " .. e) end end
print(`{passed} checks passed, {failed} failed, {#Fake.errors} script errors, {Fake.tweens} tweens, {Fake.sounds} sounds ({math.floor((os.clock() - started) * 10) / 10}s)`)
process.exit((failed == 0 and #Fake.errors == 0) and 0 or 1)
