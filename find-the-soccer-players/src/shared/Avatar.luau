-- Builds a little blocky soccer player out of parts. Used in the world, in the book, on the pop-up card and for buddies.
local Avatar = {}
local V, CF, C = Vector3.new, CFrame.new, Color3.fromRGB
local SKIN = { C(250, 212, 178), C(232, 184, 142), C(196, 138, 96), C(146, 94, 62), C(100, 64, 44) }
local BLACK, WHITE = C(24, 22, 26), C(255, 255, 255)

function Avatar.build(entry, opts)
	opts = opts or {}
	local L = entry.look
	local model = Instance.new("Model")
	model.Name = entry.id
	local root = Instance.new("Part")
	root.Name, root.Size, root.Transparency, root.Anchored, root.CanCollide, root.CanTouch, root.CanQuery, root.CastShadow = "Root", V(1, 1, 1), 1, true, false, false, false, false
	root.CFrame = CF(0, 0, 0)
	root.Parent = model
	model.PrimaryPart = root
	local function P(kind, x, y, z, sx, sy, sz, color, o) -- x, y, z is the middle. The face looks towards +z
		local part = Instance.new("Part")
		part.Name = o and o.name or "P"
		part.Anchored, part.CanCollide, part.CanTouch, part.CanQuery = true, false, false, false
		part.CastShadow = sx * sy * sz > 0.6
		part.TopSurface, part.BottomSurface = Enum.SurfaceType.Smooth, Enum.SurfaceType.Smooth
		part.Color, part.Material = color, o and o.mat or Enum.Material.SmoothPlastic
		local cf = CF(x, y, z)
		if o and o.r then cf *= CFrame.Angles(math.rad(o.r[1]), math.rad(o.r[2]), math.rad(o.r[3])) end
		if kind == "c" then -- standing cylinder
			part.Shape = Enum.PartType.Cylinder
			part.Size = V(sy, sx, sz)
			cf *= CFrame.Angles(0, 0, math.pi / 2)
		else
			part.Size = V(sx, sy, sz)
			if kind == "e" then
				local mesh = Instance.new("SpecialMesh")
				mesh.MeshType = Enum.MeshType.Sphere
				mesh.Parent = part
			end
		end
		part.CFrame = cf
		part.Parent = model
		return part
	end
	local skin, hair = SKIN[L.skin], L.hairColor
	local dark = hair:Lerp(BLACK, 0.25)

	-- boots, socks, legs, shorts
	for _, s in { -1, 1 } do
		local x = s * 0.52
		P("b", x, 0.2, 0.14, 0.86, 0.4, 1.24, BLACK) P("b", x, 0.06, 0.14, 0.9, 0.12, 1.28, L.trim or WHITE)
		P("b", x, L.lowSocks and 0.55 or 0.8, 0, 0.84, L.lowSocks and 0.34 or 0.86, 0.84, L.socks)
		P("b", x, 1.2, 0, 0.8, 1.1, 0.8, skin)
		P("b", x, 1.86, 0, 0.98, 0.8, 1, L.shorts)
	end
	-- shirt
	local torso = P("b", 0, 3.05, 0, 2, 1.8, 1.02, L.shirt, { name = "Torso" })
	if L.stripes then for _, x in { -0.62, 0, 0.62 } do P("b", x, 3.05, 0, 0.32, 1.8, 1.05, L.stripes) end end
	if L.check then for i = 0, 3 do for j = 0, 3 do if (i + j) % 2 == 0 then P("b", -0.75 + i * 0.5, 2.38 + j * 0.45, 0, 0.5, 0.45, 1.05, L.check) end end end end
	if L.trim then P("b", 0, 3.92, 0, 1.1, 0.14, 1.08, L.trim) P("b", 0, 2.2, 0, 2.04, 0.12, 1.06, L.trim) end
	-- arms: one waves
	for _, s in { -1, 1 } do
		local wave = s == 1
		local cf = wave and CF(1.36, 3.72, 0) * CFrame.Angles(0, 0, math.rad(142)) or CF(-1.4, 3.72, 0) * CFrame.Angles(0, 0, math.rad(-9))
		local function arm(y, w, h, color, kind)
			local p = P(kind or "b", 0, 0, 0, w, h, w, color, { name = wave and "Wave" or "Arm" })
			p.CFrame = cf * CF(0, -y, 0)
		end
		arm(0.38, 0.84, 1, L.shirt) arm(0.9, 0.88, 0.14, L.trim or L.shirt) arm(1.2, 0.68, 0.9, skin)
		if L.gloves then arm(1.85, 0.98, 0.74, WHITE) arm(1.5, 0.84, 0.16, L.shirt) else arm(1.74, 0.72, 0.44, skin) end
	end
	-- head and face
	P("c", 0, 4.05, 0, 0.8, 0.3, 0.8, skin)
	P("c", 0, 4.9, 0, 1.72, 1.4, 1.72, skin, { name = "Head" })
	P("c", 0, 4.9, 0, 1.56, 1.52, 1.56, skin)
	for _, s in { -1, 1 } do
		P("e", s * 0.33, 4.98, 0.74, 0.32, 0.5, 0.24, BLACK, { r = { 0, s * 22, 0 } })
		P("e", s * 0.33 - 0.05, 5.08, 0.85, 0.11, 0.15, 0.08, WHITE)
		P("b", s * 0.36, 5.33, 0.76, 0.4, 0.09, 0.14, dark, { r = { 0, s * 24, -s * 7 } })
		P("e", s * 0.88, 4.9, 0, 0.2, 0.4, 0.34, skin)
	end
	if L.beard then
		P("c", 0, 4.4, 0.03, 1.74, 0.46, 1.74, dark) P("c", 0, 4.24, 0.03, 1.6, 0.3, 1.6, dark)
		P("b", 0, 4.72, 0.86, 0.66, 0.1, 0.1, dark)
	end
	for i = -2, 2 do -- a smile
		P("b", i * 0.13, 4.5 + math.abs(i) ^ 1.6 * 0.034, 0.885 - math.abs(i) * 0.018, 0.16, 0.09, 0.08, L.beard and C(255, 240, 235) or C(120, 40, 44), { r = { 0, i * 8, i * 13 } })
	end
	-- hair
	local H = L.hair
	local function base(h) P("c", 0, 5.66, -0.02, 1.8, h or 0.34, 1.8, hair) P("b", 0, 5.2, -0.5, 1.64, 0.9, 0.9, hair) P("c", 0, 5.8, -0.02, 1.5, h or 0.34, 1.5, hair) end
	if H == "short" then base() P("b", 0, 5.62, 0.72, 1.3, 0.3, 0.42, hair)
	elseif H == "buzz" then P("c", 0, 5.6, 0, 1.76, 0.24, 1.76, dark) P("c", 0, 5.7, 0, 1.5, 0.18, 1.5, dark) P("b", 0, 5.3, -0.5, 1.6, 0.6, 0.84, dark)
	elseif H == "slick" then base() P("b", 0, 5.86, 0.24, 1.36, 0.44, 1.3, hair, { r = { -14, 0, 0 } })
	elseif H == "messy" then base() for i = 0, 6 do P("b", math.cos(i * 0.9) * 0.6, 5.86, math.sin(i * 0.9) * 0.6 + 0.1, 0.56, 0.5, 0.5, hair, { r = { i * 31, i * 57, i * 23 } }) end
	elseif H == "curly" or H == "bigcurly" or H == "longcurly" then
		local big = H == "bigcurly" and 1.25 or 1
		base()
		for i = 0, 7 do P("e", math.cos(i * 0.785) * 0.66 * big, 5.72, math.sin(i * 0.785) * 0.66 * big, 0.74 * big, 0.7 * big, 0.74 * big, hair) end
		P("e", 0, 6.02, 0, 1.2 * big, 0.7 * big, 1.2 * big, hair)
		if H == "bigcurly" then for i = 0, 6 do P("e", math.cos(i * 0.52) * 0.98, 5.25, -math.sin(i * 0.52) * 0.98, 0.74, 0.8, 0.74, hair) end end
		if H == "longcurly" then for j = 0, 2 do for i = 0, 5 do P("e", math.cos(i * 0.628) * 0.96, 5.1 - j * 0.5, -math.sin(i * 0.628) * 0.96, 0.6, 0.62, 0.6, hair) end end end
	elseif H == "mohawk" then P("c", 0, 5.58, 0, 1.76, 0.2, 1.76, dark) for i = 0, 4 do P("b", 0, 5.86 - math.abs(i - 2) * 0.05, 0.66 - i * 0.34, 0.5, 0.62, 0.4, hair, { r = { -14, 0, 0 } }) end
	elseif H == "long" then base() for _, s in { -1, 1 } do P("b", s * 0.86, 4.8, -0.2, 0.28, 1.5, 0.9, hair) end P("b", 0, 4.7, -0.86, 1.8, 1.7, 0.36, hair) P("b", 0.3, 5.6, 0.72, 0.9, 0.3, 0.44, hair, { r = { 0, 0, -10 } })
	elseif H == "ponytail" then base() P("b", 0, 5.62, 0.7, 1.3, 0.24, 0.4, hair) P("e", 0.62, 5.75, -0.85, 0.5, 0.5, 0.5, L.trim or L.shirt) P("e", 1.05, 5.2, -1.0, 0.72, 1.7, 0.72, hair, { r = { 8, 0, 24 } })
	elseif H == "bun" then base() P("e", 0, 6.05, -0.7, 0.86, 0.8, 0.86, hair)
	elseif H == "pixie" then base() P("b", 0.2, 5.76, 0.5, 1.4, 0.42, 0.9, hair, { r = { -8, 0, -13 } }) P("b", 0.75, 5.3, 0.36, 0.3, 0.7, 0.7, hair)
	elseif H == "dreads" or H == "braids" then
		base()
		if H == "dreads" then for i = 0, 8 do P("c", math.cos(i * 0.393) * 0.94, 4.7, -math.sin(i * 0.393) * 0.94 + 0.1, 0.26, 1.5, 0.26, hair) end
		else for _, s in { -1, 1 } do for j = 0, 4 do P("e", s * 1.0, 5.1 - j * 0.42, -0.3, 0.42, 0.5, 0.42, hair) end end end
	elseif H == "triangle" then P("c", 0, 5.58, 0, 1.74, 0.16, 1.74, skin:Lerp(BLACK, 0.3)) for i = 0, 2 do P("b", 0, 5.62 - i * 0.03, 0.42 + i * 0.16, 0.35 + i * 0.28, 0.22, 0.18, hair) end end
	-- extras
	if L.band then P("c", 0, 5.42, 0, 1.86, 0.2, 1.86, L.band) end
	if L.mask then P("b", 0, 5, 0.86, 1.3, 0.62, 0.16, C(30, 30, 34)) for _, s in { -1, 1 } do P("e", s * 0.33, 5, 0.95, 0.34, 0.36, 0.1, WHITE) P("e", s * 0.33, 5, 1, 0.18, 0.24, 0.08, BLACK) end end
	if L.cap then P("c", 0, 5.7, 0, 1.9, 0.5, 1.9, L.cap) P("b", 0, 5.52, 0.95, 1.3, 0.12, 0.8, L.cap) end
	if L.crown then
		local gold = C(255, 205, 50)
		P("c", 0, 6.1, 0, 1.5, 0.3, 1.5, gold, { mat = Enum.Material.Metal })
		for i = 0, 5 do P("b", math.cos(i * 1.047) * 0.64, 6.42, math.sin(i * 1.047) * 0.64, 0.26, 0.5, 0.26, gold, { mat = Enum.Material.Metal, r = { 0, -i * 60, 0 } }) end
	end
	-- a ball at their feet
	if not opts.noBall then
		P("e", 1.7, 0.62, 0.9, 1.24, 1.24, 1.24, WHITE)
		for _, d in { V(0, 1, 0), V(0.3, 0.2, 0.93), V(-0.85, 0.3, 0.43), V(0.93, 0.1, 0.35), V(0, -0.6, 0.8), V(-0.4, 0.4, -0.8) } do
			local u = d.Unit
			P("e", 1.7 + u.X * 0.56, 0.62 + u.Y * 0.56, 0.9 + u.Z * 0.56, 0.4, 0.4, 0.4, BLACK)
		end
	end
	-- shirt numbers
	for _, face in { Enum.NormalId.Front, Enum.NormalId.Back } do -- Back is +z, the chest
		local g = Instance.new("SurfaceGui")
		g.Face, g.CanvasSize, g.LightInfluence = face, Vector2.new(200, 180), 1
		local t = Instance.new("TextLabel")
		local chest = face == Enum.NormalId.Back
		t.Size, t.Position = UDim2.fromScale(chest and 0.4 or 0.8, chest and 0.4 or 0.8), UDim2.fromScale(chest and 0.3 or 0.1, chest and 0.2 or 0.1)
		t.BackgroundTransparency, t.TextScaled, t.Text = 1, true, tostring(entry.number)
		t.FontFace = Font.fromEnum(Enum.Font.FredokaOne)
		local lum = L.shirt.R * 0.3 + L.shirt.G * 0.6 + L.shirt.B * 0.1
		t.TextColor3 = lum > 0.6 and C(30, 34, 60) or WHITE
		t.TextStrokeTransparency, t.TextStrokeColor3 = 0.4, lum > 0.6 and WHITE or C(20, 20, 40)
		t.Parent = g
		g.Parent = torso
	end
	local scale = (opts.scale or 1) * (L.small and 0.66 or 1)
	if scale ~= 1 then -- shrink everything towards the feet
		for _, p in model:GetChildren() do
			if p:IsA("BasePart") and p ~= root then
				p.Size *= scale
				p.CFrame = CFrame.new(p.CFrame.Position * scale) * (p.CFrame - p.CFrame.Position)
			end
		end
	end
	return model
end

return Avatar
