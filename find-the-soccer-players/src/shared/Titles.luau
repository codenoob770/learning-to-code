-- The title over your head, by how many players you have found.
local C = Color3.fromRGB
local list = {
	{ 0, "Rookie", C(230, 230, 230) }, { 10, "Sub", C(160, 240, 150) }, { 25, "Starter", C(90, 200, 255) }, { 40, "Pro", C(255, 210, 70) },
	{ 60, "Captain", C(255, 140, 60) }, { 75, "Legend", C(255, 90, 170) }, { 90, "Ballon d'Or", C(255, 205, 40) }, { 100, "THE GOAT", C(255, 60, 60) },
}
return function(count)
	local best = list[1]
	for _, t in list do if count >= t[1] then best = t end end
	return best[2], best[3]
end
