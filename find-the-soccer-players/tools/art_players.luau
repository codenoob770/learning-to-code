-- Made-up players (nobody real) for the icon and the thumbnail.   lune run tools/art_players.luau
local fs, luau, serde, roblox = require("@lune/fs"), require("@lune/luau"), require("@lune/serde"), require("@lune/roblox")
local env = { Vector3 = roblox.Vector3, Vector2 = roblox.Vector2, UDim2 = roblox.UDim2, Color3 = roblox.Color3, CFrame = roblox.CFrame, Enum = roblox.Enum, Instance = roblox.Instance, Font = roblox.Font }
local Avatar = luau.load(fs.readFile("src/shared/Avatar.luau"), { debugName = "Avatar", environment = env })()
local C = roblox.Color3.fromRGB
local dark, brown, ginger, blond = C(24, 20, 20), C(110, 68, 36), C(214, 96, 40), C(240, 204, 110)
local W, Y = C(250, 250, 250), C(255, 214, 60)
local looks = {
	hero = { shirt = C(140, 72, 232), shorts = C(60, 30, 120), socks = C(140, 72, 232), trim = Y, skin = 2, hair = "messy", hairColor = brown },
	curls = { shirt = C(0, 190, 190), shorts = W, socks = C(0, 190, 190), trim = C(255, 130, 50), skin = 4, hair = "bigcurly", hairColor = dark },
	pony = { shirt = C(255, 96, 160), shorts = C(120, 30, 90), socks = W, trim = W, skin = 1, hair = "ponytail", hairColor = ginger },
	king = { shirt = C(255, 196, 30), shorts = C(130, 80, 10), socks = C(255, 196, 30), trim = W, skin = 3, hair = "short", hairColor = dark, beard = true, crown = true },
	keeper = { shirt = C(255, 130, 40), shorts = C(50, 50, 60), socks = C(255, 130, 40), trim = W, gloves = true, skin = 5, hair = "mohawk", hairColor = blond },
}
local out = {}
for id, look in looks do
	local parts = {}
	for _, p in Avatar.build({ id = id, number = 1, look = look }, { noBall = true }):GetChildren() do
		if p.Name ~= "Root" then table.insert(parts, { s = { p.Size.X, p.Size.Y, p.Size.Z }, cf = { p.CFrame:GetComponents() }, col = p.Color:ToHex(), sh = p:FindFirstChildOfClass("SpecialMesh") and "Ellipsoid" or p.Shape.Name }) end
	end
	out[id] = parts
end
fs.writeFile("build/art.json", serde.encode("json", out))
