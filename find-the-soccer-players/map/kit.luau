-- Building blocks for the map. Runs in Lune (not in Roblox) and creates real Roblox parts.
-- Positions are relative to the zone. For boxes and cylinders, y is the BOTTOM of the shape.
local roblox = require("@lune/roblox")
local Instance, Vector3, CFrame, Color3, Enum = roblox.Instance, roblox.Vector3, roblox.CFrame, roblox.Color3, roblox.Enum
local M = Enum.Material
local C = Color3.fromRGB

return function(zonesFolder)
	local Kit = { parts = {}, spots = {}, stars = {}, C = C, M = M, V = Vector3.new, CF = CFrame }
	local rng = 7
	function Kit.rand(lo, hi) -- same "random" map every time
		rng = (rng * 16807) % 2147483647
		return lo + (hi - lo) * (rng / 2147483647)
	end

	function Kit.zone(id, ox, oy, oz)
		local folder = Instance.new("Folder")
		folder.Name = id
		folder.Parent = zonesFolder
		local B = setmetatable({ id = id, folder = folder }, { __index = Kit })
		local O = Vector3.new(ox, oy, oz)
		B.O = O

		local function make(class, size, cf, color, material, opts)
			local part = Instance.new(class)
			part.Name = opts and opts.name or "Part"
			part.Size = size
			part.CFrame = CFrame.new(O) * cf
			part.Color = color or C(200, 200, 200)
			part.Material = material or M.SmoothPlastic
			part.Anchored = true
			part.TopSurface = Enum.SurfaceType.Smooth
			part.BottomSurface = Enum.SurfaceType.Smooth
			if opts then
				if opts.t then part.Transparency = opts.t end
				if opts.ghost then part.CanCollide = false end
				if opts.noShadow then part.CastShadow = false end
				if opts.reflect then part.Reflectance = opts.reflect end
				if opts.tag then
					for tag in string.gmatch(opts.tag, "%S+") do part:AddTag(tag) end
				end
				for k, v in opts.attr or {} do part:SetAttribute(k, v) end
				if opts.light then
					local l = Instance.new("PointLight")
					l.Color = opts.light
					l.Range = opts.range or 24
					l.Brightness = opts.bright or 1.5
					l.Parent = part
				end
			end
			part.Parent = folder
			table.insert(Kit.parts, part)
			return part
		end

		function B.box(x, y, z, sx, sy, sz, color, material, opts)
			local cf = CFrame.new(x, y + sy / 2, z)
			if opts and opts.rot then cf *= CFrame.Angles(math.rad(opts.rx or 0), math.rad(opts.rot), math.rad(opts.rz or 0)) end
			return make("Part", Vector3.new(sx, sy, sz), cf, color, material, opts)
		end
		function B.cyl(x, y, z, d, h, color, material, opts) -- standing cylinder
			local p = make("Part", Vector3.new(h, d, d), CFrame.new(x, y + h / 2, z) * CFrame.Angles(0, 0, math.pi / 2), color, material, opts)
			p.Shape = Enum.PartType.Cylinder
			return p
		end
		function B.disc(x, y, z, d, thick, color, material, opts) -- cylinder lying down, round face towards +z (rot turns it)
			local p = make("Part", Vector3.new(thick, d, d), CFrame.new(x, y, z) * CFrame.Angles(0, math.rad((opts and opts.rot or 0) + 90), 0), color, material, opts)
			p.Shape = Enum.PartType.Cylinder
			return p
		end
		function B.ball(x, y, z, d, color, material, opts) -- y is the CENTRE here
			local p = make("Part", Vector3.new(d, d, d), CFrame.new(x, y, z), color, material, opts)
			p.Shape = Enum.PartType.Ball
			return p
		end
		function B.wedge(x, y, z, sx, sy, sz, rot, color, material, opts) -- high side at +z before turning
			return make("WedgePart", Vector3.new(sx, sy, sz), CFrame.new(x, y + sy / 2, z) * CFrame.Angles(0, math.rad(rot or 0), 0), color, material, opts)
		end
		function B.beam(a, b, w, h, color, material, opts) -- a box whose TOP runs from point a to point b
			local mid, len = (a + b) / 2, (b - a).Magnitude
			local cf = CFrame.lookAt(mid, b) * CFrame.new(0, -h / 2, 0)
			return make("Part", Vector3.new(w, h, len), cf, color, material, opts)
		end
		function B.ladder(x, y, z, h, color, opts)
			return make("TrussPart", Vector3.new(2, math.floor(h / 2 + 0.5) * 2, 2), CFrame.new(x, y + math.floor(h / 2 + 0.5), z), color or C(120, 120, 130), M.Metal, opts)
		end
		-- flat slab with rectangular holes: {x1, z1, x2, z2}
		function B.slab(x1, z1, x2, z2, top, thick, holes, color, material, opts)
			local xs, zs = { x1, x2 }, { z1, z2 }
			for _, h in holes or {} do
				table.insert(xs, h[1]) table.insert(xs, h[3]) table.insert(zs, h[2]) table.insert(zs, h[4])
			end
			table.sort(xs) table.sort(zs)
			for i = 1, #zs - 1 do
				local za, zb = zs[i], zs[i + 1]
				if zb - za > 0.01 then
					local startX = nil
					for j = 1, #xs - 1 do
						local xa, xb = xs[j], xs[j + 1]
						if xb - xa > 0.01 then
							local cx, cz, inHole = (xa + xb) / 2, (za + zb) / 2, false
							for _, h in holes or {} do
								if cx > h[1] and cx < h[3] and cz > h[2] and cz < h[4] then inHole = true end
							end
							if inHole then
								if startX then B.box((startX + xa) / 2, top - thick, cz, xa - startX, thick, zb - za, color, material, opts) end
								startX = nil
							elseif not startX then
								startX = xa
							end
						end
					end
					if startX then B.box((startX + x2) / 2, top - thick, (za + zb) / 2, x2 - startX, thick, zb - za, color, material, opts) end
				end
			end
		end
		-- wall along "x" or "z" with openings {centre, width, bottom, height}
		function B.wall(axis, x, y, z, len, h, thick, color, material, openings, opts)
			local function piece(a, b, lo, hi)
				if b - a < 0.05 or hi - lo < 0.05 then return end
				local m = (a + b) / 2
				if axis == "x" then B.box(x + m, y + lo, z, b - a, hi - lo, thick, color, material, opts)
				else B.box(x, y + lo, z + m, thick, hi - lo, b - a, color, material, opts) end
			end
			local list = table.clone(openings or {})
			table.sort(list, function(p, q) return p[1] < q[1] end)
			local at = -len / 2
			for _, o in list do
				local a, b, lo, hi = o[1] - o[2] / 2, o[1] + o[2] / 2, o[3] or 0, (o[3] or 0) + (o[4] or 9)
				piece(at, a, 0, h) piece(a, b, 0, lo) piece(a, b, hi, h)
				at = b
			end
			piece(at, len / 2, 0, h)
		end
		-- hollow box room. doors = { n = {{offset, width, bottom, height}}, s =, e =, w = }
		function B.room(x, y, z, sx, sy, sz, color, material, doors, o)
			doors, o = doors or {}, o or {}
			local t = o.thick or 1
			B.wall("x", x, y, z - sz / 2 + t / 2, sx, sy, t, color, material, doors.n, o.wall)
			B.wall("x", x, y, z + sz / 2 - t / 2, sx, sy, t, color, material, doors.s, o.wall)
			B.wall("z", x + sx / 2 - t / 2, y, z, sz - 2 * t, sy, t, color, material, doors.e, o.wall)
			B.wall("z", x - sx / 2 + t / 2, y, z, sz - 2 * t, sy, t, color, material, doors.w, o.wall)
			if o.floor then B.box(x, y, z, sx - 2 * t, 0.2, sz - 2 * t, o.floor, o.floorMat or M.WoodPlanks) end
			if o.roof ~= false then
				B.slab(x - sx / 2 - (o.eave or 0), z - sz / 2 - (o.eave or 0), x + sx / 2 + (o.eave or 0), z + sz / 2 + (o.eave or 0), y + sy + 1, 1, o.roofHoles, o.roofColor or color, o.roofMat or material)
			end
		end
		function B.sign(x, y, z, w, h, text, rot, color, textColor, opts) -- front faces +z before turning
			local p = B.box(x, y, z, w, h, 0.4, color or C(30, 34, 50), M.SmoothPlastic, { rot = rot or 0, name = "Sign", ghost = opts and opts.ghost, tag = opts and opts.tag, attr = opts and opts.attr, t = opts and opts.t })
			for _, face in { Enum.NormalId.Back, opts and opts.both and Enum.NormalId.Front or nil } do
				local g = Instance.new("SurfaceGui")
				g.Face = face
				g.CanvasSize = roblox.Vector2.new(math.floor(w * 50), math.floor(h * 50))
				g.LightInfluence = 0.2
				local t = Instance.new("TextLabel")
				t.Size = roblox.UDim2.fromScale(0.94, 0.9)
				t.Position = roblox.UDim2.fromScale(0.03, 0.05)
				t.BackgroundTransparency = 1
				t.TextScaled = true
				t.FontFace = roblox.Font.fromEnum(Enum.Font.FredokaOne)
				t.TextColor3 = textColor or C(255, 255, 255)
				t.Text = text
				t.Parent = g
				g.Parent = p
			end
			return p
		end
		function B.spot(id, x, y, z, rot, opts) -- where a soccer player hides. y = floor
			assert(not Kit.spots[id], "spot used twice: " .. id)
			Kit.spots[id] = { zone = id and B.id, pos = O + Vector3.new(x, y, z), rot = rot or 0, opts = opts }
		end
		function B.star(x, y, z) table.insert(Kit.stars, { zone = B.id, pos = O + Vector3.new(x, y, z) }) end -- golden ball landing place
		function B.tree(x, z, h, leaf, trunk, y)
			y = y or 0
			B.cyl(x, y, z, h * 0.13, h * 0.6, trunk or C(110, 75, 45), M.Wood)
			B.ball(x, y + h * 0.72, z, h * 0.55, leaf or C(70, 160, 70), M.Grass, { ghost = true })
			B.ball(x + h * 0.16, y + h * 0.6, z + h * 0.1, h * 0.36, leaf or C(70, 160, 70), M.Grass, { ghost = true })
		end
		function B.palm(x, z, h, y)
			y = y or 0
			B.cyl(x, y, z, 2, h, C(150, 110, 70), M.Wood)
			for i = 0, 5 do
				B.box(x + math.cos(i * 1.047) * 4, y + h - 0.6, z + math.sin(i * 1.047) * 4, 9, 0.5, 2.6, C(70, 170, 70), M.Grass, { rot = -i * 60, rz = -16, ghost = true })
			end
		end
		function B.rock(x, y, z, s, color, material, opts)
			local o = opts or {}
			o.rot = Kit.rand(0, 90)
			return B.box(x, y, z, s * Kit.rand(0.9, 1.3), s * Kit.rand(0.6, 0.9), s * Kit.rand(0.9, 1.3), color or C(130, 130, 135), material or M.Slate, o)
		end
		function B.lamp(x, z, color, y)
			y = y or 0
			B.cyl(x, y, z, 0.8, 13, C(50, 52, 60), M.Metal)
			B.ball(x, y + 13.4, z, 2.4, color or C(255, 236, 190), M.Neon, { light = color or C(255, 226, 170), range = 28 })
		end
		function B.steps(x, y, z, dir, n, w, rise, run, color, material) -- solid stairs. dir: "n","s","e","w" = the way you go up
			local dx, dz = (dir == "e" and 1 or dir == "w" and -1 or 0), (dir == "s" and 1 or dir == "n" and -1 or 0)
			for i = 1, n do
				local d = (i - 0.5) * run
				B.box(x + dx * d, y, z + dz * d, dx ~= 0 and run or w, rise * i, dz ~= 0 and run or w, color, material)
			end
		end
		function B.portal(x, y, z, to, label, color, rot) -- to = world position
			B.cyl(x, y, z, 9, 0.6, C(40, 44, 60), M.Metal)
			B.cyl(x, y + 0.6, z, 7, 0.3, color, M.Neon, { tag = "Teleport", attr = { To = to }, light = color })
			B.cyl(x, y + 0.9, z, 7, 9, color, M.ForceField, { ghost = true, t = 0.6, noShadow = true })
			B.sign(x, y + 11, z, 14, 3.4, label, rot or 0, C(24, 26, 40), nil, { both = true, ghost = true })
		end
		-- a chain of jump platforms. list of {x, y, z, size} (y = top). style gives colours and kind
		function B.hops(list, color, material, o)
			o = o or {}
			for i, p in list do
				local s = p[4] or o.size or 4
				local opts = { tag = p.tag or o.tag, attr = p.attr or o.attr, t = p.t or o.t, name = "Hop", light = o.light, range = 12, bright = 0.8 }
				if o.round then B.cyl(p[1], p[2] - (o.thick or 1), p[3], s, o.thick or 1, p.color or color, p.mat or material, opts)
				else B.box(p[1], p[2] - (o.thick or 1), p[3], s, o.thick or 1, p[5] or s, p.color or color, p.mat or material, opts) end
			end
		end
		function B.kill(x, y, z, sx, sy, sz, color, material, opts) -- touch = back to the checkpoint
			opts = opts or {}
			opts.tag = (opts.tag or "") .. " Kill"
			return B.box(x, y, z, sx, sy, sz, color or C(255, 80, 20), material or M.Neon, opts)
		end
		function B.spinner(x, y, z, len, h, speed, color, opts) -- a killer bar that turns round. y = bottom
			opts = opts or {}
			opts.tag, opts.name = "Kill Spin", "Spinner"
			opts.attr = { Speed = speed }
			opts.ghost = true
			B.cyl(x, y, z, 1.6, h + 1, C(60, 60, 70), M.Metal)
			return B.box(x, y + 0.6, z, len, h, 1.2, color or C(255, 60, 60), M.Neon, opts)
		end
		function B.gate(x, y, z, sx, sy, sz, kind, color, material, text, rot) -- opens for players who unlocked it
			local p = B.box(x, y, z, sx, sy, sz, color, material or M.Neon, { tag = "Gate", attr = { Kind = kind }, name = "Gate", t = 0.15 })
			if text then B.sign(x, y + sy + 0.6, z, math.max(sx, sz, 12), 3, text, rot or 0, nil, nil, { both = true, ghost = true }) end
			return p
		end
		function B.button(x, y, z, group, key, color, size) -- step on it (y = floor)
			B.cyl(x, y, z, (size or 5) + 1.6, 0.4, C(50, 52, 64), M.Metal)
			return B.cyl(x, y + 0.4, z, size or 5, 0.4, color, M.Neon, { tag = "Button", attr = { Group = group, Key = key }, name = "Button", light = color, range = 14 })
		end
		function B.maze(x, z, cols, rows, cell, h, y, color, material, seed, openings, o) -- centred; openings = {{side, index}}
			local wallE, wallS, seen = {}, {}, {}
			local s = seed
			local function r(n) s = (s * 16807) % 2147483647 return s % n + 1 end
			local function k(c, w) return c * 100 + w end
			local function carve(c, w)
				seen[k(c, w)] = true
				local dirs = { { 1, 0 }, { -1, 0 }, { 0, 1 }, { 0, -1 } }
				while #dirs > 0 do
					local d = table.remove(dirs, r(#dirs))
					local c2, w2 = c + d[1], w + d[2]
					if c2 >= 1 and c2 <= cols and w2 >= 1 and w2 <= rows and not seen[k(c2, w2)] then
						if d[1] == 1 then wallE[k(c, w)] = false elseif d[1] == -1 then wallE[k(c2, w2)] = false
						elseif d[2] == 1 then wallS[k(c, w)] = false else wallS[k(c2, w2)] = false end
						carve(c2, w2)
					end
				end
			end
			carve(1, 1)
			local x0, z0 = x - cols * cell / 2, z - rows * cell / 2
			local open = {}
			for _, e in openings do open[e[1] .. e[2]] = true end
			for c = 1, cols do
				for w = 1, rows do
					local cx, cz = x0 + (c - 0.5) * cell, z0 + (w - 0.5) * cell
					if wallE[k(c, w)] ~= false and not (c == cols and open["e" .. w]) then B.box(cx + cell / 2, y, cz, 1, h, cell + 1, color, material, o) end
					if wallS[k(c, w)] ~= false and not (w == rows and open["s" .. c]) then B.box(cx, y, cz + cell / 2, cell - 1, h, 1, color, material, o) end
					if c == 1 and not open["w" .. w] then B.box(x0, y, cz, 1, h, cell + 1, color, material, o) end
					if w == 1 and not open["n" .. c] then B.box(cx, y, z0, cell - 1, h, 1, color, material, o) end
				end
			end
			return function(c, w) return x0 + (c - 0.5) * cell, z0 + (w - 0.5) * cell end
		end
		return B
	end
	return Kit
end
