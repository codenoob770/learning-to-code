-- Which scene is this place in? (nil = outside every scene)
local Zones = require(script.Parent.Zones)
return function(p)
	for i = #Zones, 1, -1 do -- the special scenes (tower, moon, caves) are last in the list, so look at them first
		local z = Zones[i]
		if p.X >= z.min.X and p.X <= z.max.X and p.Y >= z.min.Y and p.Y <= z.max.Y and p.Z >= z.min.Z and p.Z <= z.max.Z then return z end
	end
	return nil
end
