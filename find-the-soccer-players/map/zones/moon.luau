return function(Kit)
	local B = Kit.zone("moon", 0, 900, 0)
	local C, M, V = B.C, B.M, B.V
	local g1, g2, blue = C(190, 192, 200), C(150, 152, 162), C(120, 200, 255)
	B.slab(-130, -110, 130, 110, 0, 24, { { 50, -90, 86, -54 } }, g1, M.Slate)
	for _, p in { { -60, -60, 26 }, { 20, 60, 20 }, { -100, 20, 16 }, { 90, 40, 24 }, { 0, -80, 14 }, { -30, 80, 18 } } do for k = 0, 11 do local a = k * 0.5236 B.box(p[1] + math.cos(a) * p[3] / 2, 0, p[2] + math.sin(a) * p[3] / 2, 3, 2.4, p[3] * 0.28, g2, M.Slate, { rot = -math.deg(a) }) end end
	for i = 1, 14 do B.rock(B.rand(-125, 40), 0, B.rand(-105, 105), B.rand(2, 5), g2, M.Slate) end
	B.portal(0, 0, 24, V(290, 5, 330), "BACK TO EARTH", C(120, 220, 140), 0)
	B.box(-6, 0, -20, 0.4, 14, 0.4, C(230, 230, 236), M.Metal) B.box(-1.6, 9, -20, 8, 5, 0.3, C(60, 180, 90), M.Fabric, { ghost = true })
	-- moon base: the way in is a hatch on the roof
	B.room(-80, 0, 60, 44, 14, 34, C(230, 232, 240), M.Metal, { n = { { -10, 8, 5, 5 }, { 10, 8, 5, 5 } } }, { floor = C(120, 126, 144), floorMat = M.DiamondPlate, roofHoles = { { -70, 62, -62, 70 } } })
	for _, x in { -90, -70 } do B.box(x, 5, 43.5, 8, 5, 0.4, blue, M.Glass, { t = 0.5 }) end
	B.cyl(-88, 15, 56, 14, 5, C(200, 204, 216), M.Metal) B.cyl(-88, 20, 56, 9, 3, C(200, 204, 216), M.Metal) B.sign(-80, 9.4, 42.6, 24, 3, "MOON BASE. DOOR ON THE ROOF", 180, C(30, 36, 60))
	B.box(-96, 0.2, 72, 8, 4, 5, C(60, 70, 100), M.Metal) B.box(-96, 4.2, 73, 7, 3, 0.4, C(90, 255, 180), M.Neon, { light = C(90, 255, 180) }) B.ball(-80, 12, 60, 1.6, C(230, 240, 255), M.Neon, { light = C(230, 240, 255), range = 44 }) B.box(-66, 0.2, 73, 6, 6, 5, C(210, 160, 60), M.Metal)
	B.spot("son", -98, 0.2, 62, 90)
	-- the deepest crater: float down between the laser rings
	B.room(68, -96, -72, 44, 73, 44, g2, M.Slate, {}, { roof = false, thick = 4 }) B.box(68, -98, -72, 44, 2, 44, g2, M.Slate)
	for i, y in { -20, -38, -56, -74 } do B.spinner(68, y, -72, 34, 1.6, ({ 60, -75, 90, -105 })[i], C(255, 60, 90)) end B.cyl(68, -96, -72, 2, 98, C(70, 72, 84), M.Metal)
	for k = 0, 3 do B.ball(68 + math.cos(k * 1.57 + 0.8) * 20, -92 + k * 22, -72 + math.sin(k * 1.57 + 0.8) * 20, 2, blue, M.Neon, { light = blue, range = 40, ghost = true }) end
	B.portal(80, -96, -60, V(40, 904, -72), "UP", C(120, 220, 140), 180) B.spot("debruyne", 56, -96, -84, 45)
	-- rocks that vanish
	local x, y, z = -146, 2, -60
	for i = 1, 11 do
		local rest = i % 5 == 0
		B.hops({ { x, y, z, rest and 6 or 4.4 - i * 0.12, tag = not rest and "Vanish" or nil } }, rest and g1 or C(150, 190, 230), M.Slate, { thick = 3 })
		if rest then B.spinner(x, y, z, 10, 1.8, 90, C(255, 60, 90)) end
		x -= 20 z += ({ 26, -18, 24 })[i % 3 + 1] y += ({ 7, 3, 9 })[i % 3 + 1]
	end
	B.cyl(x - 4, y - 5, z, 18, 5, C(255, 214, 110), M.Slate, { light = C(255, 220, 130), range = 50 }) B.spot("mbappe", x - 6, y, z, 90)
	-- asteroid trail to the end of space
	local ax, ay, az, ang = 150, 4, 50, 0.3
	for i = 1, 18 do
		local rest = i % 6 == 0
		local s = rest and 6 or math.max(4.6 - i * 0.12, 2.8)
		B.hops({ { ax, ay, az, s, tag = (not rest and i % 2 == 0) and "Vanish" or nil } }, rest and C(200, 170, 120) or (i % 2 == 0 and C(255, 170, 120) or g2), M.Slate, { thick = 3 })
		if rest then B.spinner(ax, ay, az, 10, 1.8, 100, C(255, 60, 90)) end
		B.ball(ax, ay - 5, az, s + 2, g2, M.Slate, { ghost = true })
		ax += math.cos(ang) * 33 az += math.sin(ang) * 33 ay += 8 + (i % 3) * 2
		if ax > 330 then ang = math.pi - 0.5 elseif az > 300 then ang = -math.pi * 0.75 elseif ax < -40 and ang > 0 then ang = -0.6 else ang += 0.16 end
	end
	B.cyl(ax, ay - 6, az, 20, 6, C(255, 205, 90), M.Slate, { light = C(255, 220, 120), range = 60 }) B.spot("marta", ax, ay, az, 180)
	for i = 1, 26 do local a, r = i * 2.4, B.rand(230, 380) B.ball(math.cos(a) * r, B.rand(-60, 240), math.sin(a) * r, B.rand(5, 18), g2, M.Slate, { ghost = true, noShadow = true }) end
	B.ball(-260, 60, -300, 120, C(70, 140, 220), M.SmoothPlastic, { ghost = true, noShadow = true, name = "Earth" }) B.ball(-250, 74, -282, 92, C(90, 180, 110), M.Grass, { ghost = true, noShadow = true })
	B.star(-40, 1, 0) B.star(60, 1, 80) B.star(-110, 1, -90)
end
