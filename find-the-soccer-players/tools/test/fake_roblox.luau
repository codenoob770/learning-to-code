-- A tiny pretend Roblox, so the real game scripts can run and be tested without Roblox Studio.
local fs, luau, roblox = require("@lune/fs"), require("@lune/luau"), require("@lune/roblox")
local Fake = { now = 0, errors = {}, tweens = 0 }

---------------------------------------------------------------- time and threads
local sleeping = {}
local names = setmetatable({}, { __mode = "k" })
local function resume(co, ...)
	local ok, wait = coroutine.resume(co, ...)
	if not ok then table.insert(Fake.errors, debug.traceback(co, tostring(wait))) return end
	if coroutine.status(co) ~= "dead" and type(wait) == "number" then table.insert(sleeping, { at = Fake.now + wait, co = co }) end
end
local task = {}
function task.spawn(f, ...) local co = type(f) == "thread" and f or coroutine.create(f) resume(co, ...) return co end
function task.defer(f, ...) local args = table.pack(...) return task.delay(0, function() f(table.unpack(args, 1, args.n)) end) end
function task.delay(t, f, ...) local args = table.pack(...) local co = coroutine.create(function() f(table.unpack(args, 1, args.n)) end) table.insert(sleeping, { at = Fake.now + t, co = co }) return co end
function task.wait(t) local from = Fake.now coroutine.yield(math.max(t or 0, 0.001)) return Fake.now - from end
function Fake.advance(dt)
	Fake.now += dt
	for _ = 1, 50 do
		local ready, rest = {}, {}
		for _, s in sleeping do table.insert(s.at <= Fake.now and ready or rest, s) end
		sleeping = rest
		if #ready == 0 then break end
		table.sort(ready, function(a, b) return a.at < b.at end)
		for _, s in ready do resume(s.co) end
	end
end

---------------------------------------------------------------- events
local signals, nextId, objects = {}, 0, {}
local function idOf(inst)
	local id = inst:GetAttribute("__id")
	if not id then nextId += 1 id = nextId inst:SetAttribute("__id", id) end
	return id
end
local function newSignal()
	local s = { list = {} }
	function s:Connect(fn) local c = { fn = fn } table.insert(s.list, c) function c:Disconnect() c.fn = nil end return c end
	s.Once = s.Connect
	function s:Wait() s.waiting = s.waiting or {} table.insert(s.waiting, coroutine.running()) return coroutine.yield("event") end
	function s:Fire(...)
		for _, c in table.clone(s.list) do if c.fn then task.spawn(c.fn, ...) end end
		local w = s.waiting s.waiting = nil
		for _, co in w or {} do task.spawn(co, ...) end
	end
	return s
end
function Fake.signal(inst, name)
	local key = idOf(inst) .. "/" .. name
	signals[key] = signals[key] or newSignal()
	return signals[key]
end
local function event(class, name) roblox.implementProperty(class, name, function(self) return Fake.signal(self, name) end, function() error(name .. " is an event") end) end
for class, list in {
	GuiButton = { "Activated" }, Players = { "PlayerAdded", "PlayerRemoving" }, Player = { "CharacterAdded" }, RunService = { "Heartbeat", "RenderStepped" },
	UserInputService = { "InputBegan", "InputEnded" }, BasePart = { "Touched" }, RemoteEvent = { "OnServerEvent", "OnClientEvent" }, Instance = { "AttributeChanged", "DescendantAdded" }, DataModel = { "Loaded" },
} do for _, n in list do event(class, n) end end

---------------------------------------------------------------- properties and methods that only exist while a game runs
local extra = {} -- values we keep ourselves
local function value(class, name, default)
	roblox.implementProperty(class, name, function(self)
		local v = extra[idOf(self) .. "/" .. name]
		if v == nil then v = type(default) == "function" and default(self) or default end
		return v
	end, function(self, v) extra[idOf(self) .. "/" .. name] = v end)
end
-- Lune parts only know their CFrame, so ".Position" is looked up through this
local function at(o)
	if typeof(o) ~= "Instance" or not o:IsA("BasePart") then return o end
	return setmetatable({}, { __index = function() return o.CFrame.Position end, __newindex = function(_, _, v) o.CFrame = roblox.CFrame.new(v) * (o.CFrame - o.CFrame.Position) end })
end
value("BasePart", "AssemblyLinearVelocity", roblox.Vector3.new()) value("BasePart", "AssemblyAngularVelocity", roblox.Vector3.new())
value("Player", "Character") value("Player", "UserId", 0) value("Player", "DisplayName", "?")
value("Players", "LocalPlayer") value("Camera", "ViewportSize", roblox.Vector2.new(1280, 720)) value("Humanoid", "MoveDirection", roblox.Vector3.new())
value("GuiObject", "AbsoluteSize", roblox.Vector2.new(100, 100)) value("UserInputService", "TouchEnabled", true)
value("ScrollingFrame", "CanvasPosition", roblox.Vector2.new())
local function method(class, name, fn) roblox.implementMethod(class, name, fn) end
method("Instance", "WaitForChild", function(self, name) return (assert(self:FindFirstChild(name), "WaitForChild would wait for ever: " .. name)) end)
method("Instance", "GetPropertyChangedSignal", function(self, name) return Fake.signal(self, "changed_" .. name) end)
method("Instance", "GetAttributeChangedSignal", function(self, name) return Fake.signal(self, "attr_" .. name) end)
method("Model", "PivotTo", function(self, cf)
	local root = self.PrimaryPart or self:FindFirstChild("HumanoidRootPart")
	local move = cf * root.CFrame:Inverse()
	for _, p in self:GetDescendants() do if p:IsA("BasePart") then p.CFrame = move * p.CFrame end end
end)
method("Players", "GetPlayers", function(self) local out = {} for _, p in self:GetChildren() do if p.ClassName == "Player" then table.insert(out, p) end end return out end)
method("Players", "GetPlayerByUserId", function(self, id) for _, p in self:GetPlayers() do if p.UserId == id then return p end end return nil end)
method("Players", "GetPlayerFromCharacter", function(self, c) for _, p in self:GetPlayers() do if c and p.Character == c then return p end end return nil end)
method("DataModel", "IsLoaded", function() return true end)
method("DataModel", "BindToClose", function(self, fn) Fake.closing = fn end)
method("Humanoid", "ChangeState", function(self, state) assert(typeof(state) == "EnumItem") end)
method("BasePart", "SetNetworkOwner", function() end)
method("SoundService", "PlayLocalSound", function(self, s) assert(s.ClassName == "Sound") Fake.sounds = (Fake.sounds or 0) + 1 end)
method("TweenService", "Create", function(self, object, info, goal)
	assert(info.isTweenInfo, "needs TweenInfo")
	return { Play = function() Fake.tweens += 1 for k, v in goal do local _ = object[k] object[k] = v end end }
end)
method("CollectionService", "GetTagged", function(self, tag)
	local out = {}
	for _, i in self.Parent:GetDescendants() do if i:HasTag(tag) then table.insert(out, i) end end
	return out
end)
method("Terrain", "FillBlock", function(self, cf, size, mat) assert(typeof(cf) == "CFrame" and typeof(size) == "Vector3") Fake.water = (Fake.water or 0) + 1 end)
method("PhysicsService", "RegisterCollisionGroup", function(self, name) Fake.group = name end)
method("PhysicsService", "CollisionGroupSetCollidable", function(self, a, b, on) assert(a == Fake.group and b == Fake.group and on == false) end)
method("Workspace", "GetServerTimeNow", function() return Fake.now end)

---------------------------------------------------------------- what is under your feet
local grids = {}
local function gridFor(ws)
	local key = idOf(ws)
	if grids[key] then return grids[key] end
	local g = {}
	for _, p in ws.Map:GetDescendants() do
		if p:IsA("BasePart") then
			local r = p.Size.Magnitude / 2
			local c = p.CFrame
			local ex = math.abs(c.RightVector.X) * p.Size.X / 2 + math.abs(c.UpVector.X) * p.Size.Y / 2 + math.abs(c.LookVector.X) * p.Size.Z / 2
			local ez = math.abs(c.RightVector.Z) * p.Size.X / 2 + math.abs(c.UpVector.Z) * p.Size.Y / 2 + math.abs(c.LookVector.Z) * p.Size.Z / 2
			for x = (c.X - ex) // 20, (c.X + ex) // 20 do for z = (c.Z - ez) // 20, (c.Z + ez) // 20 do local k = x * 1000 + z g[k] = g[k] or {} table.insert(g[k], p) end end
		end
	end
	grids[key] = g
	return g
end
local function inside(p, v, pad)
	local l, s = p.CFrame:PointToObjectSpace(v), p.Size / 2
	if p.ClassName == "Part" and p.Shape.Name == "Cylinder" then return math.abs(l.X) <= s.X + pad and l.Y * l.Y + l.Z * l.Z <= (s.Y + pad) ^ 2 end
	return math.abs(l.X) <= s.X + pad and math.abs(l.Y) <= s.Y + pad and math.abs(l.Z) <= s.Z + pad
end
method("Workspace", "Blockcast", function(self, cf, size, dir, params)
	assert(params.kind == "ray")
	for d = 0, -dir.Y, 0.15 do
		local v = cf.Position - roblox.Vector3.new(0, d + size.Y / 2, 0)
		for _, p in gridFor(self)[(v.X // 20) * 1000 + v.Z // 20] or {} do if p.CanCollide and inside(p, v, 0.02) then return { Instance = p } end end
	end
	return nil
end)
method("Workspace", "GetPartBoundsInBox", function(self, cf, size, params)
	assert(params.kind == "overlap")
	local out = {}
	for y = -0.5, 0.5, 0.125 do
		local v = (cf * roblox.CFrame.new(0, y * size.Y, 0)).Position
		for _, p in gridFor(self)[(v.X // 20) * 1000 + v.Z // 20] or {} do if p:HasTag("Kill") and inside(p, v, 0.7) then table.insert(out, p) end end
	end
	return out
end)

---------------------------------------------------------------- saving
Fake.store, Fake.storeBroken = {}, false
local serde = require("@lune/serde")
method("DataStoreService", "GetDataStore", function(self, name)
	if Fake.storeBroken == "unpublished" then error("You must publish this place to the web to access DataStore.") end
	local s = {}
	function s:GetAsync(key) task.wait(0.1) if Fake.storeBroken then error("502: API Services rejected request") end return Fake.store[key] and serde.decode("json", Fake.store[key]) end
	function s:UpdateAsync(key, fn)
		task.wait(0.1)
		if Fake.storeBroken then error("502: API Services rejected request") end
		local new = fn(Fake.store[key] and serde.decode("json", Fake.store[key]))
		Fake.store[key] = serde.encode("json", new) -- only things that can really be saved
		return new
	end
	return s
end)

---------------------------------------------------------------- running scripts
local function params(kind) return { new = function() return setmetatable({ kind = kind }, { __newindex = function(t, k, v) assert(({ FilterType = 1, FilterDescendantsInstances = 1, RespectCanCollide = 1, IgnoreWater = 1, MaxParts = 1 })[k], "no such parameter " .. k) rawset(t, k, v) end }) end } end
function Fake.world(place) -- one computer: the server, or one player's device
	local game = roblox.deserializePlace(place)
	local W = { game = game, workspace = game:GetService("Workspace") }
	game:GetService("UserInputService").TouchEnabled = true
	local loaded = {}
	local env = {
		game = game, workspace = W.workspace, task = task, warn = function(...) table.insert(Fake.warnings, table.concat({ ... }, " ")) end,
		os = setmetatable({ clock = function() return Fake.now end }, { __index = os }),
		OverlapParams = params("overlap"), RaycastParams = params("ray"),
		TweenInfo = { new = function(t, style, dir) assert(type(t) == "number" and (style == nil or typeof(style) == "EnumItem") and (dir == nil or typeof(dir) == "EnumItem")) return { isTweenInfo = true } end },
		Random = { new = function() return { NextInteger = function(_, a, b) return math.random(a, b) end } end },
	}
	for _, n in { "Vector3", "Vector2", "UDim2", "UDim", "Color3", "CFrame", "Enum", "Instance", "Font", "ColorSequence", "ColorSequenceKeypoint", "NumberSequence", "NumberRange", "PhysicalProperties" } do env[n] = assert(roblox[n], n) end
	local function run(module)
		local e = table.clone(env)
		e.script = module
		e.require = function(m)
			assert(typeof(m) == "Instance" and m.ClassName == "ModuleScript", "require needs a ModuleScript")
			local id = idOf(m)
			if loaded[id] == nil then loaded[id] = run(m)() end
			return loaded[id]
		end
		e.__at = at
		local source = module.Source:gsub("([%a_][%w_%.%[%]]*)%.Position%f[%W]", "__at(%1).Position")
		return luau.load(source, { debugName = module.Name, environment = e })
	end
	W.require = function(m) loaded[idOf(m)] = loaded[idOf(m)] or run(m)() return loaded[idOf(m)] end
	W.start = function(script) task.spawn(run(script)) end
	return W
end
function Fake.character(world, name, position)
	local m = roblox.Instance.new("Model") m.Name = name
	for n, off in { HumanoidRootPart = 0, Head = 1.5 } do
		local p = roblox.Instance.new("Part") p.Name = n p.Size = roblox.Vector3.new(2, n == "Head" and 1 or 2, 1) p.CFrame = roblox.CFrame.new(position + roblox.Vector3.new(0, off, 0)) p.Parent = m
	end
	local h = roblox.Instance.new("Humanoid") h.Parent = m
	h.Health, h.WalkSpeed, h.MoveDirection = 100, 20, roblox.Vector3.new()
	m.PrimaryPart = m.HumanoidRootPart
	for _, p in m:GetChildren() do if p:IsA("BasePart") then p.AssemblyLinearVelocity, p.AssemblyAngularVelocity = roblox.Vector3.new(), roblox.Vector3.new() end end
	m.Parent = world.workspace
	return m
end
Fake.warnings = {}
Fake.task = task
return Fake
