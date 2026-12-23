-- FIND THE SOCCER PLAYERS: the screen. Title, buttons, pop-ups and messages.
if not game:IsLoaded() then game.Loaded:Wait() end
local Players, RunService = game:GetService("Players"), game:GetService("RunService")
local ReplicatedStorage, UserInputService = game:GetService("ReplicatedStorage"), game:GetService("UserInputService")
local TextChatService = game:GetService("TextChatService")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config, Roster, Rarities = require(Shared.Config), require(Shared.Roster), require(Shared.Rarities)
local UI, State, World = require(script.UI), require(script.State), require(script.World)
local Book, Menus = require(script.Book), require(script.Menus)
local ToServer, ToClient = ReplicatedStorage.Remotes.ToServer, ReplicatedStorage.Remotes.ToClient
local player, C = Players.LocalPlayer, Color3.fromRGB
local center = Enum.TextXAlignment.Center
local function nameOf(e) return Config.UseRealNames and e.name or e.nick end

pcall(function() -- put the chat at the bottom, so it is not behind our buttons
	TextChatService:FindFirstChildOfClass("ChatWindowConfiguration").VerticalAlignment = Enum.VerticalAlignment.Bottom
end)

---------------------------------------------------------------- always on screen
local hud = UI.screen("Hud", 1)
local info = UI.box(hud, 10, 6, 214, 66, UI.panel, nil, 16, UI.ink)
local countText = UI.text(info, "0 / 100", 12, 8, 100, 24, UI.white, nil, true)
local coinText = UI.text(info, "💰 0", 120, 8, 84, 24, UI.yellow, { TextXAlignment = Enum.TextXAlignment.Right }, true)
local track = UI.box(info, 12, 40, 190, 14, UI.ink, nil, 7)
local bar = UI.box(track, 0, 0, UDim2.fromScale(0.001, 1), 0, UI.green, nil, 7)

local popups = UI.screen("Popups", 5)
local windowsRoot = UI.screen("Windows", 10, true)
local windows = { book = Book.create(windowsRoot), party = Menus.party(windowsRoot), map = Menus.map(windowsRoot), shop = Menus.shop(windowsRoot) }
local function open(name)
	local wasOpen = windows[name].open
	for _, w in windows do w.set(false) end
	windows[name].set(not wasOpen)
end
for i, b in { { "📖", "BOOK", C(232, 72, 92), "book" }, { "🤝", "CO-OP", UI.green, "party" }, { "🗺️", "MAP", UI.blue, "map" }, { "👟", "SHOP", UI.orange, "shop" } } do
	local col, row = (i - 1) % 2, (i - 1) // 2
	local button = UI.button(hud, "", 10 + col * 109, 82 + row * 66, 105, 58, b[3], function() open(b[4]) end)
	button.Label.Visible = false
	UI.text(button, b[1], 4, 3, 97, 30, UI.white, { TextXAlignment = center })
	UI.text(button, b[2], 4, 34, 97, 20, UI.white, { TextXAlignment = center }, true)
	if b[4] == "party" then
		local dot = UI.box(button, UDim2.new(1, -16, 0, -8), 0, 26, 26, UI.red, { Name = "Dot", Visible = false }, 13)
		UI.text(dot, "!", 0, 2, 26, 22, UI.white, { TextXAlignment = center })
		State.onChange(function() dot.Visible = #State.invites > 0 end)
	end
end
local partyList = UI.box(hud, 10, 218, 214, 200, UI.panel, { BackgroundTransparency = 1 })
UI.new("UIListLayout", { Padding = UDim.new(0, 5), SortOrder = Enum.SortOrder.LayoutOrder, Parent = partyList })

local sprint, back, nextRadar
sprint = UI.button(hud, "🏃 SPRINT", UDim2.new(1, -300, 1, -72), 0, 128, 54, UI.panel2, function() World.setSprint(not World.sprinting) end)
sprint.Visible = UserInputService.TouchEnabled
function World.onSprint(on) sprint.BackgroundColor3 = on and UI.green or UI.panel2 end
nextRadar = 0
local radar = UI.button(hud, "📡 RADAR", 0, 0, 105, 40, UI.pink, function(b)
	local now = os.clock()
	if now < nextRadar then return end
	local text, color, heat = World.radar()
	if not text then return end
	nextRadar = now + 8
	World.toast(text, color)
	if heat > 0 then UI.tune({ heat, heat }, 0.14) end
	b.BackgroundColor3 = UI.panel2
	task.spawn(function()
		for left = 8, 1, -1 do b.Label.Text = `📡 {left}` task.wait(1) end
		b.Label.Text, b.BackgroundColor3 = "📡 RADAR", UI.pink
	end)
end)
radar.Position = UDim2.new(0.5, -52, 1, -50)
back = UI.button(hud, "🚩 BACK TO CHECKPOINT", UDim2.new(0.5, -120, 1, -104), 0, 240, 44, UI.yellow, function() World.toCheckpoint() end)
back.Visible = false
local warning = UI.text(hud, "⚠️ Saving is off (publish the game and turn on API access)", UDim2.new(1, -330, 1, -22), 0, 322, 16, UI.yellow, { TextXAlignment = Enum.TextXAlignment.Right, Visible = false }, true)


State.onChange(function()
	countText.Text, coinText.Text = `⚽ {State.count}/{#Roster.list}`, `💰 {State.coins}`
	UI.tween(bar, 0.5, { Size = UDim2.fromScale(math.max(State.count / #Roster.list, 0.001), 1) })
	warning.Visible = not State.canSave
	for _, c in partyList:GetChildren() do if c:IsA("Frame") then c:Destroy() end end
	for i, m in State.party do
		local row = UI.box(partyList, 0, 0, 214, 34, UI.panel, { LayoutOrder = i, BackgroundTransparency = 0.15 }, 10)
		UI.text(row, `🤝 {m.name}  {m.found}`, 8, 7, 138, 20, UI.white, nil, true)
		UI.button(row, "GO", 156, 4, 52, 26, UI.blue, function() ToServer:FireServer("GoTo", m.id) end)
	end

end)

---------------------------------------------------------------- messages at the top
local stack = UI.box(popups, UDim2.new(0.5, -230, 0, 6), 0, 460, 200, UI.panel, { BackgroundTransparency = 1 })
UI.new("UIListLayout", { Padding = UDim.new(0, 6), HorizontalAlignment = Enum.HorizontalAlignment.Center, SortOrder = Enum.SortOrder.LayoutOrder, Parent = stack })
local order = 0
local function toast(text, color, big)
	order += 1
	local live = {}
	for _, c in stack:GetChildren() do if c:IsA("Frame") then table.insert(live, c) end end
	table.sort(live, function(a, b) return a.LayoutOrder < b.LayoutOrder end)
	if #live >= 3 then live[1]:Destroy() end
	local row = UI.box(stack, 0, 0, 460, big and 48 or 38, UI.ink, { LayoutOrder = order, BackgroundTransparency = 0.15 }, 14)
	UI.new("UIStroke", { Color = color or UI.dim, Thickness = 2, Parent = row })
	UI.text(row, text, 12, 5, 436, big and 38 or 28, color or UI.white, { max = big and 24 or 20, TextXAlignment = center, TextWrapped = true })
	task.delay(big and 6 or 4.2, function() if row.Parent then row:Destroy() end end)
end
World.toast = toast

local banner = UI.text(popups, "", UDim2.new(0.5, -300, 0.7, -10), 0, 600, 56, UI.white, { TextXAlignment = center, TextTransparency = 1 }, true)
local bannerSub = UI.text(popups, "", UDim2.new(0.5, -300, 0.7, 46), 0, 600, 26, UI.yellow, { TextXAlignment = center, TextTransparency = 1 }, true)
banner.UIStroke.Thickness = 4
local bannerId, playing = 0, false
function World.onZone(zone)
	if not playing then return end
	bannerId += 1
	local id, have, all = bannerId, 0, 0
	for _, e in Roster.list do if e.zone == zone.id then all += 1 if State.found[e.id] then have += 1 end end end
	banner.Text, banner.TextColor3 = `{zone.emoji} {zone.name}`, zone.color:Lerp(C(255, 255, 255), 0.35)
	bannerSub.Text = have == all and "You found everybody here! ⭐" or `{have} of {all} players found`
	for _, t in { banner, bannerSub } do UI.tween(t, 0.35, { TextTransparency = 0 }) UI.tween(t.UIStroke, 0.35, { Transparency = 0 }) end
	task.delay(2.6, function()
		if id ~= bannerId then return end
		for _, t in { banner, bannerSub } do UI.tween(t, 0.6, { TextTransparency = 1 }) UI.tween(t.UIStroke, 0.6, { Transparency = 1 }) end
	end)
end

local flash = UI.new("Frame", { Size = UDim2.fromScale(1, 1), BackgroundColor3 = UI.red, BackgroundTransparency = 1, BorderSizePixel = 0, Parent = UI.screen("Flash", 4, true) })
local function blink(color, strength, seconds)
	flash.BackgroundColor3, flash.BackgroundTransparency = color, 1 - strength
	UI.tween(flash, seconds, { BackgroundTransparency = 1 })
end
function World.onHurt()
	blink(UI.red, 0.5, 0.5)
	UI.tune({ 0.6, 0.42 }, 0.1)
end

---------------------------------------------------------------- YOU FOUND SOMEBODY!
local queues, showing, spinning = { [true] = {}, [false] = {} }, {}, nil -- your own finds in the middle, your partner's at the side
local function confetti(color, amount)
	for i = 1, amount do
		local bit = UI.new("Frame", { Size = UDim2.fromOffset(10, 16), BackgroundColor3 = i % 3 == 0 and UI.white or i % 3 == 1 and color or UI.yellow, BorderSizePixel = 0, Rotation = math.random(0, 180), Position = UDim2.new(0.5, math.random(-60, 60), 0.4, 0), ZIndex = 0, Parent = popups })
		local x, time = math.random(-460, 460), 0.9 + math.random() * 0.9
		UI.tween(bit, time, { Position = UDim2.new(0.5, x, 0.4, math.random(120, 380)), Rotation = math.random(-500, 500) })
		UI.tween(bit, time, { BackgroundTransparency = 1 }, Enum.EasingStyle.Quint, Enum.EasingDirection.In)
		task.delay(time, function() bit:Destroy() end)
	end
end
local function card(e, by, mine)
	local rarity = Rarities[e.rarity]
	local w, h = mine and 430 or 330, mine and 226 or 104
	local top = mine and UDim2.new(0.5, 0, 0.5, 0) or UDim2.new(1, -w / 2 - 12, 0.42, 0)
	local box = UI.box(popups, top, 0, w, h, rarity.color:Lerp(UI.ink, 0.72), { AnchorPoint = Vector2.new(0.5, 0.5) }, 20)
	UI.new("UIStroke", { Color = rarity.color, Thickness = 5, Parent = box })
	local scale = UI.new("UIScale", { Scale = 0.2, Parent = box })
	UI.tween(scale, 0.35, { Scale = 1 }, Enum.EasingStyle.Back)
	local pic = UI.box(box, 12, 12, mine and 150 or 80, h - 24, rarity.color:Lerp(C(255, 255, 255), 0.4), { ClipsDescendants = true }, 14)
	local _, model = UI.portrait(pic, e, { Size = UDim2.fromScale(1, 1) }, { bust = not mine })
	local x = mine and 174 or 102
	if mine then
		spinning = model
		UI.text(box, "YOU FOUND", x, 12, 242, 20, UI.yellow, nil, true)
		UI.text(box, nameOf(e), x, 33, 242, 38, UI.white, nil, true)
		local badge = UI.box(box, x, 76, 150, 28, rarity.color:Lerp(UI.ink, 0.15), nil, 14)
		UI.text(badge, rarity.name, 8, 4, 134, 20, UI.white, { TextXAlignment = center }, true)
		UI.text(box, `+{rarity.coins} 💰`, x + 158, 78, 84, 24, UI.yellow, nil, true)
		UI.text(box, e.fact, x, 110, 242, 104, UI.white, { max = 18, TextWrapped = true, TextYAlignment = Enum.TextYAlignment.Top })
	else
		UI.text(box, by .. " found", x, 12, 216, 19, UI.green, nil, true)
		UI.text(box, nameOf(e), x, 33, 216, 28, UI.white, nil, true)
		UI.text(box, `{rarity.name}   +{rarity.coins} 💰`, x, 68, 216, 22, rarity.color, nil, true)
	end
	if e.rarity >= 7 then blink(rarity.color, mine and 0.75 or 0.3, 1.2) end
	if mine then confetti(rarity.color, 14 + e.rarity * 4) end
	local tune = { 1, 1.26, 1.5, 2 }
	if e.rarity >= 5 then table.insert(tune, 2.52) end
	if e.rarity >= 9 then for _, n in { 2, 2.52, 3 } do table.insert(tune, n) end end
	UI.tune(tune, 0.09, mine and 0.5 or 0.3)
	task.wait(mine and (e.rarity >= 9 and 6.5 or 4) or 2.8)
	UI.tween(scale, 0.2, { Scale = 0.01 })
	task.wait(0.22)
	if spinning == model then spinning = nil end
	box:Destroy()
end
local function showNext(mine)
	if showing[mine] then return end
	showing[mine] = true
	while #queues[mine] > 0 do
		local n = table.remove(queues[mine], 1)
		card(n[1], n[2], mine)
	end
	showing[mine] = false
end
local turn = 0
RunService.Heartbeat:Connect(function(dt)
	if spinning then
		turn += dt
		spinning:PivotTo(CFrame.Angles(0, math.sin(turn * 2) * 0.6, 0))
	end
	local checkpoint, character = World.checkpoint, player.Character
	local root = character and character:FindFirstChild("HumanoidRootPart")
	local show = false
	if checkpoint and root then
		local d = root.Position - checkpoint
		show = d.Y < -14 and math.abs(d.X) < 90 and math.abs(d.Z) < 90
	end
	if back.Visible ~= show then back.Visible = show end
end)

---------------------------------------------------------------- invites
local inviteBox
local function invite(id, name)
	if inviteBox then inviteBox:Destroy() end
	local box = UI.box(popups, UDim2.new(0.5, 0, 0.45, 0), 0, 380, 120, UI.panel, { AnchorPoint = Vector2.new(0.5, 0.5) }, 18, UI.green)
	inviteBox = box
	UI.text(box, `🤝 {name} wants to team up!`, 14, 14, 352, 32, UI.white, { TextXAlignment = center }, true)
	local function close() if inviteBox == box then inviteBox = nil end box:Destroy() end
	UI.button(box, "JOIN", 20, 58, 164, 46, UI.green, function() ToServer:FireServer("Accept", id) close() end)
	UI.button(box, "NOT NOW", 196, 58, 164, 46, UI.panel2, function() ToServer:FireServer("Decline", id) close() end)
	UI.tune({ 1.2, 1.5, 1.2, 1.5 }, 0.12)
	task.delay(30, function() if box.Parent then close() end end)
end

---------------------------------------------------------------- the title screen
local title, titleGui = UI.screen("Title", 20, true)
hud.Parent.Enabled = false
UI.box(title, 0, 0, UDim2.fromScale(1, 1), 0, C(10, 14, 34), { BackgroundTransparency = 0.45 }, 0)
local logo = UI.box(title, UDim2.new(0.5, 0, 0.27, 0), 0, 720, 170, UI.panel, { AnchorPoint = Vector2.new(0.5, 0.5), BackgroundTransparency = 1 })
UI.text(logo, "FIND THE", 0, 0, 720, 58, UI.white, { TextXAlignment = center }, true).UIStroke.Thickness = 5
UI.text(logo, "SOCCER PLAYERS", 0, 54, 720, 96, UI.yellow, { TextXAlignment = center }, true).UIStroke.Thickness = 7
UI.text(title, `{#Roster.list} players  •  12 places  •  {#Rarities} rarities`, UDim2.new(0.5, -300, 0.27, 84), 0, 600, 26, UI.white, { TextXAlignment = center }, true)
local buttons = UI.box(title, UDim2.new(0.5, 0, 0.68, 0), 0, 640, 150, UI.panel, { AnchorPoint = Vector2.new(0.5, 0.5), BackgroundTransparency = 1 })
local function begin(coop)
	if playing or not State.ready then return end
	playing = true
	titleGui.Enabled = false
	hud.Parent.Enabled = true
	local camera = workspace.CurrentCamera
	camera.CameraType = Enum.CameraType.Custom
	local humanoid = player.Character and player.Character:FindFirstChildOfClass("Humanoid")
	if humanoid then camera.CameraSubject = humanoid end
	UI.tune({ 1, 1.26, 1.5 })
	if World.zone then World.onZone(World.zone) end
	if coop then open("party")
	elseif State.count == 0 then
		toast("👋 Walk into a soccer player to collect them!", UI.yellow, true)
		task.delay(6, function() toast(UserInputService.TouchEnabled and "🏃 Tap SPRINT to run faster" or "🏃 Hold SHIFT to run faster", UI.white) end)
		task.delay(12, function() toast("📖 Stuck? Your STICKER BOOK has hints!", UI.white) end)
	end
end
local function choice(x, head, sub, color, coop)
	local b = UI.button(buttons, "", x, 10, 300, 120, color, function() begin(coop) end)
	b.Label.Visible = false
	UI.text(b, head, 10, 16, 280, 54, UI.white, { TextXAlignment = center }, true).UIStroke.Thickness = 4
	return UI.text(b, sub, 10, 76, 280, 26, UI.white, { TextXAlignment = center }, true)
end
local soloText = choice(10, "SOLO", "Loading...", UI.blue, false)
local coopText = choice(330, "🤝 CO-OP", "Loading...", UI.green, true)
State.onChange(function()
	soloText.Text = State.count > 0 and `Keep hunting! {State.count} found` or "Find them all by yourself"
	coopText.Text = "Every find counts for both!"
end)
task.spawn(function() -- fly around the stadium behind the title
	local camera, t = workspace.CurrentCamera, 0
	while not playing do
		camera.CameraType = Enum.CameraType.Scriptable
		t += RunService.RenderStepped:Wait() * 0.08
		camera.CFrame = CFrame.lookAt(Vector3.new(math.sin(t) * 130, 62, math.cos(t) * 130), Vector3.new(0, 14, 0))
	end
end)

---------------------------------------------------------------- news from the server
local on = {}
function on.State(state) State.apply(state) end
function on.Toast(text, color) toast(text, color) end
function on.Announce(text, color) toast(text, color, true) UI.tune({ 1.5, 2 }, 0.1, 0.25) end
function on.Found(id, by, mine)
	local e = Roster.byId[id]
	if not e then return end
	World.cheer(id)
	table.insert(queues[mine], { e, by })
	task.spawn(showNext, mine)
end
function on.Invite(id, name) invite(id, name) end
function on.Moved() World.moved() end
ToClient.OnClientEvent:Connect(function(what, ...) if on[what] then on[what](...) end end)

UserInputService.InputBegan:Connect(function(input, typing)
	if typing or not playing then return end
	local key = input.KeyCode
	if key == Enum.KeyCode.B then open("book") elseif key == Enum.KeyCode.M then open("map") elseif key == Enum.KeyCode.P then open("party") end
end)
UI.watchSize()
World.start()
ToServer:FireServer("Ready")
