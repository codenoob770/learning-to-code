-- Everything that moves or reacts around you: characters, lava, bounce pads, doors, light, sprinting, buddies.
local Players, RunService, Lighting = game:GetService("Players"), game:GetService("RunService"), game:GetService("Lighting")
local CollectionService, UserInputService = game:GetService("CollectionService"), game:GetService("UserInputService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage.Shared
local Config, Roster, Rarities = require(Shared.Config), require(Shared.Roster), require(Shared.Rarities)
local Avatar, zoneAt, Zones = require(Shared.Avatar), require(Shared.ZoneAt), require(Shared.Zones)
local UI, State = require(script.Parent.UI), require(script.Parent.State)
local player = Players.LocalPlayer
local V, CF = Vector3.new, CFrame.new
local World = { zone = nil, onZone = nil, sprinting = false, checkpoint = nil, onHurt = nil, toast = nil }
local function nameOf(e) return Config.UseRealNames and e.name or e.nick end
local moon
for _, z in Zones do if z.id == "moon" then moon = z end end

local function body()
	local character = player.Character
	local root = character and character:FindFirstChild("HumanoidRootPart")
	local humanoid = character and character:FindFirstChildOfClass("Humanoid")
	if root and humanoid and humanoid.Health > 0 then return root, humanoid, character end
	return nil
end

---------------------------------------------------------------- the soccer players standing around the map
local figures, figureFolder = {}, UI.new("Folder", { Name = "Figures", Parent = workspace })
local spots = {}
for _, part in workspace:WaitForChild("Spots"):GetChildren() do
	local e = Roster.byId[part.Name]
	if e then table.insert(spots, { entry = e, base = part.CFrame, pos = part.Position, phase = #spots * 1.7 }) end
end
local function dress(spot) -- sparkles when you still need them, a name when you have them
	local f = figures[spot.entry.id]
	if not f then return end
	local found = State.found[spot.entry.id] == true
	if f.found == found then return end
	f.found = found
	if f.tag then f.tag:Destroy() f.tag = nil end
	f.sparkle.Enabled = not found
	if found then
		f.tag = UI.new("BillboardGui", { Size = UDim2.fromScale(7, 1.2), StudsOffset = V(0, 7.4 * (spot.entry.look.small and 0.7 or 1), 0), MaxDistance = 90, Adornee = f.model.PrimaryPart, Parent = f.model.PrimaryPart })
		UI.text(f.tag, "✅ " .. nameOf(spot.entry), UDim2.fromScale(0, 0), 0, UDim2.fromScale(1, 1), 0, Rarities[spot.entry.rarity].color, { TextXAlignment = Enum.TextXAlignment.Center }, true)
	end
end
local function makeFigure(spot)
	local model = Avatar.build(spot.entry)
	local color = Rarities[spot.entry.rarity].color
	local sparkle = UI.new("ParticleEmitter", { Texture = "rbxasset://textures/particles/sparkles_main.dds", Color = ColorSequence.new(color), Rate = 7, Lifetime = NumberRange.new(0.8, 1.4), Speed = NumberRange.new(1, 3), SpreadAngle = Vector2.new(180, 180), Size = NumberSequence.new(0.5, 0), LightEmission = 0.8, Enabled = false, Parent = model:FindFirstChild("Torso") })
	if spot.entry.zone == "caves" then UI.new("PointLight", { Color = color, Range = 14, Brightness = 1.2, Parent = model.PrimaryPart }) end
	model:PivotTo(spot.base)
	model.Parent = figureFolder
	figures[spot.entry.id] = { model = model, sparkle = sparkle }
	dress(spot)
end
function World.cheer(id) -- a happy spin when somebody finds them
	if figures[id] then figures[id].spin = os.clock() end
end
local function figureStep(eye)
	local budget = 3
	for _, spot in spots do
		local far = (spot.pos - eye).Magnitude
		local f = figures[spot.entry.id]
		if f and far > 420 then f.model:Destroy() figures[spot.entry.id] = nil
		elseif not f and far < 330 and budget > 0 then budget -= 1 makeFigure(spot) end
	end
end
local function figureDance(eye, now)
	for _, spot in spots do
		local f = figures[spot.entry.id]
		if f and (spot.pos - eye).Magnitude < 110 then
			local spin = f.spin and math.clamp((now - f.spin) / 0.9, 0, 1) or 1
			local hop = math.abs(math.sin(now * 2.4 + spot.phase)) * 0.32 + math.sin(spin * math.pi) * 3
			f.model:PivotTo(spot.base * CF(0, hop, 0) * CFrame.Angles(0, math.sin(now * 1.1 + spot.phase) * 0.22 + spin * math.pi * 4, 0))
		end
	end
end

---------------------------------------------------------------- buddies: a mini player that follows you
local buddies = {}
local function buddyStep(eye, now, dt)
	for _, p in Players:GetPlayers() do
		local id, key = p:GetAttribute("Buddy"), p.UserId
		local root = p.Character and p.Character:FindFirstChild("HumanoidRootPart")
		local b = buddies[key]
		if b and (b.id ~= id or not root or (root.Position - eye).Magnitude > 160) then b.model:Destroy() buddies[key] = nil b = nil end
		if not b and id and root and Roster.byId[id] and (root.Position - eye).Magnitude < 130 then
			local model = Avatar.build(Roster.byId[id], { scale = 0.42, noBall = true })
			model.Parent = figureFolder
			b = { id = id, model = model, at = root.Position }
			buddies[key] = b
		end
		if b then
			local goal = (root.CFrame * CF(2.8, -2.9, 2.6)).Position
			local moving = (goal - b.at).Magnitude
			b.at = moving > 30 and goal or b.at:Lerp(goal, math.clamp(dt * 7, 0, 1))
			local look = root.CFrame.LookVector
			local hop = math.abs(math.sin(now * (moving > 0.6 and 11 or 3))) * (moving > 0.6 and 0.9 or 0.15)
			b.model:PivotTo(CF(b.at + V(0, hop, 0)) * CFrame.Angles(0, math.atan2(look.X, look.Z), 0)) -- their face looks the way you look
		end
	end
	for key, b in buddies do if not Players:GetPlayerByUserId(key) then b.model:Destroy() buddies[key] = nil end end
end

---------------------------------------------------------------- your partners shine through walls
local shine = {}
local function partnerStep(from)
	local want = {}
	for _, m in State.party do
		local p = Players:GetPlayerByUserId(m.id)
		local head = p and p.Character and p.Character:FindFirstChild("Head")
		if head then
			want[m.id] = true
			local s = shine[m.id]
			if s and s.character ~= p.Character then s.light:Destroy() s.tag:Destroy() s = nil end
			if not s then
				s = { character = p.Character }
				s.light = UI.new("Highlight", { FillTransparency = 1, OutlineColor = UI.green, DepthMode = Enum.HighlightDepthMode.AlwaysOnTop, Adornee = p.Character, Parent = p.Character })
				s.tag = UI.new("BillboardGui", { Size = UDim2.fromOffset(150, 34), StudsOffset = V(0, 5.4, 0), AlwaysOnTop = true, Adornee = head, Parent = head })
				s.text = UI.text(s.tag, "", UDim2.fromScale(0, 0), 0, UDim2.fromScale(1, 1), 0, UI.green, { TextXAlignment = Enum.TextXAlignment.Center }, true)
				shine[m.id] = s
			end
			s.text.Text = `{m.name}  {math.floor((head.Position - from).Magnitude / 3)}m`
			s.tag.Enabled = (head.Position - from).Magnitude > 25
		end
	end
	for id, s in shine do if not want[id] then s.light:Destroy() s.tag:Destroy() shine[id] = nil end end
end

---------------------------------------------------------------- doors, spinners, vanishing blocks
local gateParts = CollectionService:GetTagged("Gate")
local function gateStep()
	for _, g in gateParts do
		local open = player:GetAttribute("Gate_" .. tostring(g:GetAttribute("Kind"))) == true
		if g.CanCollide == open then
			g.CanCollide = not open
			UI.tween(g, 0.5, { Transparency = open and 0.88 or 0.15 })
		end
	end
end
local spinners = {}
for _, part in CollectionService:GetTagged("Spin") do table.insert(spinners, { part = part, base = part.CFrame, speed = math.rad(part:GetAttribute("Speed") or 60), pos = part.Position }) end
local function spinStep(eye)
	local t = workspace:GetServerTimeNow() % 3600 -- the same for everybody
	for _, s in spinners do
		if (s.pos - eye).Magnitude < 260 then s.part.CFrame = s.base * CFrame.Angles(0, t * s.speed, 0) end
	end
end
local vanishing = {}
local function vanish(part)
	if vanishing[part] then return end
	vanishing[part] = true
	local before = part.Transparency
	UI.tween(part, 0.9, { Transparency = 0.75 }, Enum.EasingStyle.Linear)
	task.delay(0.95, function()
		part.CanCollide, part.Transparency = false, 0.95
		task.wait(1.8)
		part.CanCollide, part.Transparency = true, before
		vanishing[part] = nil
	end)
end
for _, part in CollectionService:GetTagged("SecretPath") do
	UI.new("ParticleEmitter", { Texture = "rbxasset://textures/particles/sparkles_main.dds", Color = ColorSequence.new(UI.yellow), Rate = 1.5, Lifetime = NumberRange.new(0.8, 1.4), Speed = NumberRange.new(0.2, 0.8), Size = NumberSequence.new(0.35, 0), LightEmission = 1, Parent = part })
end

---------------------------------------------------------------- lava, falling, checkpoints
local safe, safeSince, hurtUntil, bounceUntil, bouncePower, portalUntil, lastFloor = nil, 0, 0, 0, 0, 0, nil
local lava = OverlapParams.new()
lava.FilterType = Enum.RaycastFilterType.Include
lava.FilterDescendantsInstances = CollectionService:GetTagged("Kill")
local floorParams = RaycastParams.new()
floorParams.FilterType = Enum.RaycastFilterType.Exclude
floorParams.RespectCanCollide, floorParams.IgnoreWater = true, true

function World.moveTo(position)
	local root, _, character = body()
	if not root then return end
	root.AssemblyLinearVelocity = Vector3.zero
	character:PivotTo(CF(position) * root.CFrame.Rotation)
	safe, safeSince, hurtUntil = position, os.clock(), os.clock() + 1.2
end
local function goBack(hurt)
	local root = body()
	if not root then return end
	World.moveTo(safe or V(0, 5, 24))
	if hurt and World.onHurt then World.onHurt() end
end
function World.moved() -- the server moved us (map or partner)
	local root = body()
	safe, safeSince, hurtUntil = root and root.Position or nil, os.clock(), os.clock() + 1.2
end
function World.toCheckpoint() if World.checkpoint then World.moveTo(World.checkpoint) end end
local function flatSize(part) -- how wide the floor is, for boxes and cylinders
	local s, c = part.Size, part.CFrame
	local up = { math.abs(c.RightVector.Y), math.abs(c.UpVector.Y), math.abs(c.LookVector.Y) }
	if up[1] > up[2] and up[1] > up[3] then return math.min(s.Y, s.Z) elseif up[2] > up[3] then return math.min(s.X, s.Z) end
	return math.min(s.X, s.Y)
end
local function floorStep(root, humanoid, character, now)
	local p = root.Position
	-- falling out of the world, or off the moon (its deepest crater goes down to 804)
	if World.zone == moon and p.Y < 780 and p.Y > 600 then World.moveTo((safe and safe.Y > 850) and safe or moon.spawn) return end
	if p.Y < -260 then goBack(false) return end
	-- lava and spinning bars
	if now > hurtUntil and #workspace:GetPartBoundsInBox(root.CFrame * CF(0, -0.3, 0), V(1.8, 5.8, 1.4), lava) > 0 then goBack(true) return end
	if now < bounceUntil then
		local v = root.AssemblyLinearVelocity
		root.AssemblyLinearVelocity = V(v.X, bouncePower, v.Z)
		return
	end
	floorParams.FilterDescendantsInstances = { character, figureFolder }
	local reach = humanoid.RigType == Enum.HumanoidRigType.R15 and humanoid.HipHeight + root.Size.Y / 2 or 3
	local hit = workspace:Blockcast(CF(p), V(1.6, 1, 1.6), V(0, -reach - 0.1, 0), floorParams)
	local part = hit and hit.Instance
	if not part or root.AssemblyLinearVelocity.Y > 8 then lastFloor, safeSince = nil, now return end
	if part:HasTag("Bounce") then
		bouncePower, bounceUntil = part:GetAttribute("Power") or 90, now + 0.05
		humanoid:ChangeState(Enum.HumanoidStateType.Jumping)
		UI.sound(0.8, 0.35)
	elseif part:HasTag("Vanish") then vanish(part)
	elseif part:HasTag("Teleport") and now > portalUntil then
		portalUntil = now + 2
		UI.tune({ 0.8, 1.2, 1.8 }, 0.06)
		World.moveTo(part:GetAttribute("To") + V(0, 3.5, 0))
		return
	end
	if part:HasTag("Checkpoint") and (not World.checkpoint or (World.checkpoint - p).Magnitude > 14) then
		World.checkpoint = p + V(0, 0.5, 0)
		if World.toast then World.toast("🚩 Checkpoint! You can come back here if you fall.", UI.yellow) end
		UI.tune({ 1.2, 1.6 })
	end
	-- remember the last big safe floor: that is where lava sends you back to
	if part ~= lastFloor then lastFloor, safeSince = part, now end
	if now - safeSince > 0.35 and part.Name ~= "Hop" and part.CanCollide and not part:HasTag("Vanish") and not part:HasTag("Kill") and not part:HasTag("Bounce") and (part == workspace.Terrain or part:HasTag("Checkpoint") or flatSize(part) >= 8) then
		safe = p + V(0, 0.5, 0)
	end
end

---------------------------------------------------------------- the light and gravity of each scene
local tint, air = Lighting:WaitForChild("Tint"), Lighting:FindFirstChildOfClass("Atmosphere")
local function sky(zone)
	local s = zone.sky
	local inside = s.dark or s.gravity
	if inside or Lighting.ClockTime < 5 then Lighting.ClockTime = s.clock else UI.tween(Lighting, 2, { ClockTime = s.clock }) end
	UI.tween(tint, 1.5, { TintColor = s.tint })
	UI.tween(Lighting, 1, {
		Ambient = s.dark and Color3.fromRGB(104, 98, 142) or Color3.fromRGB(96, 100, 112),
		OutdoorAmbient = s.dark and Color3.fromRGB(70, 66, 100) or s.gravity and Color3.fromRGB(150, 154, 170) or Color3.fromRGB(140, 146, 160),
		Brightness = s.dark and 0 or 2.4,
	})
	if air then UI.tween(air, 1.5, { Haze = s.haze, Density = (inside and 0 or 0.28) }) end
	workspace.Gravity = s.gravity or 196.2
end

---------------------------------------------------------------- sprinting
function World.setSprint(on)
	World.sprinting = on
	if World.onSprint then World.onSprint(on) end
end
UserInputService.InputBegan:Connect(function(input, typing)
	if typing then return end
	if input.KeyCode == Enum.KeyCode.LeftShift or input.KeyCode == Enum.KeyCode.RightShift then World.setSprint(true)
	elseif input.KeyCode == Enum.KeyCode.ButtonL3 then World.setSprint(not World.sprinting) end
end)
UserInputService.InputEnded:Connect(function(input)
	if input.KeyCode == Enum.KeyCode.LeftShift or input.KeyCode == Enum.KeyCode.RightShift then World.setSprint(false) end
end)
local view = 70
local function runStep(humanoid, dt)
	local speed = World.sprinting and Config.SprintSpeed + State.boots * Config.BootsBonus or Config.WalkSpeed
	if humanoid.WalkSpeed ~= speed then humanoid.WalkSpeed = speed end
	local goal = World.sprinting and humanoid.MoveDirection.Magnitude > 0.1 and 78 or 70
	view += (goal - view) * math.clamp(dt * 6, 0, 1)
	if math.abs(workspace.CurrentCamera.FieldOfView - view) > 0.05 then workspace.CurrentCamera.FieldOfView = view end
end

---------------------------------------------------------------- the radar: warm or cold?
function World.radar() -- returns a text and a color
	local root = body()
	if not root or not World.zone then return nil end
	local best, left, secret = math.huge, 0, 0
	for _, s in spots do
		if s.entry.zone == World.zone.id and not State.found[s.entry.id] then
			left += 1
			if s.entry.rarity <= 8 then best = math.min(best, (s.pos - root.Position).Magnitude) else secret += 1 end
		end
	end
	local place = `{World.zone.emoji} {World.zone.name}`
	if left == 0 then return `📡 You found everybody in {place}! Try another place.`, UI.green, 0 end
	if best == math.huge then return `📡 Only super secret players are left in {place}. The radar can't see them... check your hints!`, UI.pink, 0 end
	local word, color, heat = "❄️ FREEZING", UI.blue, 0.7
	if best < 25 then word, color, heat = "🔥 SUPER HOT! Look around you!", UI.red, 2 elseif best < 55 then word, color, heat = "🌶️ HOT", UI.orange, 1.6
	elseif best < 100 then word, color, heat = "☀️ WARM", UI.yellow, 1.25 elseif best < 160 then word, color, heat = "🥶 COLD", UI.blue, 0.95 end
	return `📡 {word}  ({left} left in {place})`, color, heat
end

function World.start()
	State.onChange(function() for _, s in spots do dress(s) end gateStep() end)
	player.AttributeChanged:Connect(gateStep)
	gateStep()
	local slow = 0
	RunService.Heartbeat:Connect(function(dt)
		local now = os.clock()
		local eye = workspace.CurrentCamera.CFrame.Position
		slow += dt
		spinStep(eye)
		figureDance(eye, now)
		buddyStep(eye, now, dt)
		local root, humanoid, character = body()
		if slow > 0.2 then
			slow = 0
			figureStep(eye)
			partnerStep(root and root.Position or eye)
			local zone = root and zoneAt(root.Position)
			if zone and zone ~= World.zone then
				World.zone = zone
				sky(zone)
				if World.onZone then World.onZone(zone) end
			end
		end
		if root then
			runStep(humanoid, dt)
			floorStep(root, humanoid, character, now)
		end
	end)
	player.CharacterAdded:Connect(function() safe, safeSince, hurtUntil = nil, os.clock(), os.clock() + 2 end)
end
return World
