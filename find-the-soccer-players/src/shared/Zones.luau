-- The scenes. `spawn` is where fast travel drops you, `min`/`max` is the box that counts as being inside.
local V, C = Vector3.new, Color3.fromRGB
local function square(cx, cz, lo, hi) return V(cx - 200, lo or -40, cz - 200), V(cx + 200, hi or 330, cz + 200) end
local Z = {}
local function zone(id, name, emoji, color, spawn, min, max, sky)
	table.insert(Z, { id = id, name = name, emoji = emoji, color = color, spawn = spawn, min = min, max = max, sky = sky })
end
local a, b = square(0, 0)
zone("stadium", "Grand Stadium", "🏟️", C(70, 200, 90), V(0, 4, 24), a, b, { clock = 14, haze = 1, tint = C(255, 255, 255) })
a, b = square(0, -400)
zone("city", "Goal City", "🏙️", C(90, 150, 255), V(0, 4, -224), a, b, { clock = 16.6, haze = 2, tint = C(255, 244, 230) })
a, b = square(0, 400)
zone("beach", "Samba Beach", "🏖️", C(255, 214, 90), V(0, 4, 224), a, b, { clock = 13, haze = 1.2, tint = C(255, 252, 236) })
a, b = square(-400, 0)
zone("jungle", "Lost Jungle", "🌴", C(40, 160, 70), V(-224, 4, 0), a, b, { clock = 11, haze = 3, tint = C(226, 255, 226) })
a, b = square(400, 0)
zone("desert", "Golden Desert", "🏜️", C(240, 180, 80), V(224, 4, 0), a, b, { clock = 15.5, haze = 2.6, tint = C(255, 238, 208) })
a, b = square(-400, -400)
zone("snow", "Snowy Peak", "❄️", C(150, 220, 255), V(-224, 4, -400), a, b, { clock = 10, haze = 3, tint = C(230, 244, 255) })
a, b = square(400, -400)
zone("volcano", "Volcano Island", "🌋", C(255, 90, 40), V(224, 4, -400), a, b, { clock = 18.1, haze = 4, tint = C(255, 222, 206) })
a, b = square(-400, 400)
zone("candy", "Candy Kingdom", "🍭", C(255, 130, 200), V(-224, 4, 400), a, b, { clock = 12, haze = 1.4, tint = C(255, 236, 248) })
a, b = square(400, 400)
zone("school", "Soccer School", "🏫", C(255, 160, 60), V(224, 4, 400), a, b, { clock = 14, haze = 1, tint = C(255, 255, 255) })
zone("caves", "Crystal Caves", "💎", C(120, 90, 255), V(0, -146, -300), V(-200, -230, -400), V(200, -60, 100), { clock = 0, haze = 1, tint = C(222, 214, 255), dark = true })
zone("moon", "Moon Base", "🌙", C(200, 205, 220), V(0, 904, 0), V(-400, 800, -400), V(400, 1200, 400), { clock = 0, haze = 0, tint = C(240, 244, 255), gravity = 60 })
zone("tower", "GOAT Tower", "🐐", C(255, 205, 40), V(-150, 5, -112), V(-190, 24, -190), V(-110, 460, -110), { clock = 14, haze = 1, tint = C(255, 250, 230) })
return Z
