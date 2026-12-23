-- Saves every character as data, so tools/preview.mjs can draw them.
local fs, luau, serde, roblox = require("@lune/fs"), require("@lune/luau"), require("@lune/serde"), require("@lune/roblox")
local env = { Vector3 = roblox.Vector3, Vector2 = roblox.Vector2, UDim2 = roblox.UDim2, Color3 = roblox.Color3, CFrame = roblox.CFrame, Enum = roblox.Enum, Instance = roblox.Instance, Font = roblox.Font }
local function load(n) return luau.load(fs.readFile("src/shared/" .. n .. ".luau"), { debugName = n, environment = env })() end
local Roster, Avatar = load("Roster"), load("Avatar")
local out, most = {}, 0
for _, e in Roster.list do
	local m, parts = Avatar.build(e), {}
	for _, p in m:GetChildren() do if p.Name ~= "Root" then table.insert(parts, { s = { p.Size.X, p.Size.Y, p.Size.Z }, cf = { p.CFrame:GetComponents() }, col = p.Color:ToHex(), m = p.Material.Name, sh = p:FindFirstChildOfClass("SpecialMesh") and "Ellipsoid" or p.Shape.Name, n = p.Name }) end end
	most = math.max(most, #parts)
	table.insert(out, { id = e.id, name = e.name, number = e.number, rarity = e.rarity, parts = parts })
end
fs.writeFile("build/avatars.json", serde.encode("json", out)) print(#out .. " characters, at most " .. most .. " parts each")
