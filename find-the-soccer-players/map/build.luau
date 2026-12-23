-- Builds FindTheSoccerPlayers.rbxl.   Run:  lune run map/build.luau   (from the find-the-soccer-players folder)
local fs, luau, process, serde = require("@lune/fs"), require("@lune/luau"), require("@lune/process"), require("@lune/serde")
local roblox = require("@lune/roblox")
local Instance, Vector3, Color3, Enum = roblox.Instance, roblox.Vector3, roblox.Color3, roblox.Enum

local function shared(name) return luau.load(fs.readFile("src/shared/" .. name .. ".luau"), { debugName = name, environment = { Vector3 = Vector3, Color3 = Color3 } })() end
local Zones, Roster = shared("Zones"), shared("Roster")

local game = Instance.new("DataModel")
local ws = game:GetService("Workspace")
local mapFolder = Instance.new("Folder") mapFolder.Name = "Map" mapFolder.Parent = ws
local Kit = require("./kit")(mapFolder)
for _, z in Zones do (require("./zones/" .. z.id) :: any)(Kit) end

-- every player needs exactly one hiding spot, in the right scene
for _, p in Roster.list do
	local s = Kit.spots[p.id]
	assert(s, "no hiding spot for " .. p.id)
	assert(s.zone == p.zone, `{p.id} is in {s.zone} but the roster says {p.zone}`)
end
for id in Kit.spots do assert(Roster.byId[id], "unknown player in map: " .. id) end

local spotsFolder = Instance.new("Folder") spotsFolder.Name = "Spots" spotsFolder.Parent = ws
for _, p in Roster.list do
	local s = Kit.spots[p.id]
	local part = Instance.new("Part")
	part.Name, part.Size, part.Transparency, part.Anchored, part.CanCollide, part.CanTouch, part.CanQuery = p.id, Vector3.new(4, 1, 4), 1, true, false, false, false
	part.CFrame = roblox.CFrame.new(s.pos) * roblox.CFrame.Angles(0, math.rad(s.rot), 0)
	part.Parent = spotsFolder
end
local starsFolder = Instance.new("Folder") starsFolder.Name = "GoldenBallSpots" starsFolder.Parent = ws
for i, s in Kit.stars do
	local part = Instance.new("Part")
	part.Name, part.Size, part.Transparency, part.Anchored, part.CanCollide, part.CanTouch, part.CanQuery = s.zone, Vector3.new(2, 1, 2), 1, true, false, false, false
	part.CFrame = roblox.CFrame.new(s.pos) part.Parent = starsFolder
end
local spawnPart = Instance.new("SpawnLocation")
spawnPart.Name, spawnPart.Size, spawnPart.CFrame, spawnPart.Anchored, spawnPart.Neutral, spawnPart.Duration = "SpawnLocation", Vector3.new(16, 0.4, 10), roblox.CFrame.new(0, 0.4, 24), true, true, 0
spawnPart.Color, spawnPart.Material, spawnPart.TopSurface = Color3.fromRGB(255, 255, 255), Enum.Material.Neon, Enum.SurfaceType.Smooth
spawnPart.Transparency = 0.5
spawnPart.Parent = ws
ws.FallenPartsDestroyHeight = -900
ws.StreamingEnabled = false

-- sky and light
local L = game:GetService("Lighting")
L.ClockTime, L.Brightness, L.OutdoorAmbient, L.Ambient, L.GlobalShadows, L.EnvironmentDiffuseScale, L.EnvironmentSpecularScale = 14, 2.4, Color3.fromRGB(140, 146, 160), Color3.fromRGB(96, 100, 112), true, 0.6, 0.5
pcall(function() L.Technology = Enum.Technology.ShadowMap end) -- nice shadows, and still fast on a phone
local function add(class, props) local i = Instance.new(class) for k, v in props do i[k] = v end i.Parent = L return i end
add("Atmosphere", { Density = 0.28, Offset = 0.1, Color = Color3.fromRGB(200, 214, 235), Decay = Color3.fromRGB(110, 120, 150), Glare = 0.1, Haze = 1 })
add("BloomEffect", { Intensity = 0.5, Size = 20, Threshold = 1.6 })
add("ColorCorrectionEffect", { Name = "Tint", Saturation = 0.12, Contrast = 0.06 })
add("SunRaysEffect", { Intensity = 0.05, Spread = 0.6 })
add("Sky", { StarCount = 4000, CelestialBodiesShown = true })

-- scripts
local RS, SSS, SP = game:GetService("ReplicatedStorage"), game:GetService("ServerScriptService"), game:GetService("StarterPlayer")
local function put(path, class, name, parent)
	local s = Instance.new(class) s.Name = name s.Source = fs.readFile(path) s.Parent = parent return s
end
local sharedFolder = Instance.new("Folder") sharedFolder.Name = "Shared" sharedFolder.Parent = RS
for _, f in fs.readDir("src/shared") do put("src/shared/" .. f, "ModuleScript", (f:gsub("%.luau$", "")), sharedFolder) end
local remotes = Instance.new("Folder") remotes.Name = "Remotes" remotes.Parent = RS
for _, n in { "ToServer", "ToClient" } do local r = Instance.new("RemoteEvent") r.Name = n r.Parent = remotes end
local function tree(dir, parent)
	if not fs.isDir(dir) then return end
	local main
	for _, f in fs.readDir(dir) do
		if f:match("^Main%.") then main = put(dir .. "/" .. f, dir:match("server") and "Script" or "LocalScript", "Main", parent) end
	end
	for _, f in fs.readDir(dir) do if not f:match("^Main%.") then put(dir .. "/" .. f, "ModuleScript", (f:gsub("%.luau$", "")), main or parent) end end
end
tree("src/server", SSS)
local sps = Instance.new("StarterPlayerScripts") sps.Parent = SP
tree("src/client", sps)
SP.CharacterUseJumpPower, SP.CharacterJumpPower, SP.CharacterWalkSpeed, SP.EnableMouseLockOption, SP.CameraMaxZoomDistance = true, 50, 20, false, 60
game:GetService("Players").RespawnTime = 1.5
local SG = game:GetService("StarterGui") SG.ScreenOrientation = Enum.ScreenOrientation.LandscapeSensor

fs.writeFile("FindTheSoccerPlayers.rbxl", roblox.serializePlace(game))

-- a copy of the map as data, for the checking tools
local out = { parts = {}, spots = {}, zones = {}, stars = {} }
for _, p in Kit.parts do
	local r = { p.CFrame:GetComponents() }
	local label
	for _, g in p:GetChildren() do if g.ClassName == "SurfaceGui" then label = { g:FindFirstChildOfClass("TextLabel").Text, g:FindFirstChildOfClass("TextLabel").TextColor3:ToHex() } end end
	local light = p:FindFirstChildOfClass("PointLight")
	local attr = {} for k, v in p:GetAttributes() do attr[k] = typeof(v) == "Vector3" and { v.X, v.Y, v.Z } or v end
	table.insert(out.parts, { z = p.Parent.Name, n = p.Name, c = p.ClassName, s = { p.Size.X, p.Size.Y, p.Size.Z }, cf = r, col = p.Color:ToHex(), m = p.Material.Name, t = p.Transparency, k = p.CanCollide, sh = p.ClassName == "Part" and p.Shape.Name or p.ClassName, tags = p:GetTags(), attr = next(attr) and attr or nil, label = label, light = light and { light.Color:ToHex(), light.Range } or nil })
end
for _, p in Roster.list do local s = Kit.spots[p.id] table.insert(out.spots, { id = p.id, name = p.name, rarity = p.rarity, zone = p.zone, pos = { s.pos.X, s.pos.Y, s.pos.Z }, rot = s.rot }) end
for _, z in Zones do table.insert(out.zones, { id = z.id, spawn = { z.spawn.X, z.spawn.Y, z.spawn.Z }, min = { z.min.X, z.min.Y, z.min.Z }, max = { z.max.X, z.max.Y, z.max.Z }, gravity = z.gravity, color = z.color:ToHex() }) end
for _, s in Kit.stars do table.insert(out.stars, { zone = s.zone, pos = { s.pos.X, s.pos.Y, s.pos.Z } }) end
fs.writeDir("build") fs.writeFile("build/map.json", serde.encode("json", out))
print(#Kit.parts .. " parts, " .. #Roster.list .. " players")
