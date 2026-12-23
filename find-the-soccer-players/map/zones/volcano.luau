return function(Kit)
	local B = Kit.zone("volcano", 400, 0, -400)
	local C, M, V = B.C, B.M, B.V
	local rock, rock2, char, lava = C(84, 74, 76), C(104, 90, 88), C(58, 50, 54), C(255, 96, 24)
	local vx, vz = 50, -10
	B.slab(-200, -200, 200, 200, 0, 38, { { -110, -194, 2, -116 }, { -160, 130, 30, 192 } }, char, M.Basalt)
	B.box(-150, 0, 0, 90, 0.15, 14, C(120, 104, 100), M.Cobblestone)
	-- gate
	for _, s in { -1, 1 } do B.box(-150, 0, s * 12, 8, 26, 8, rock, M.Basalt) B.ball(-150, 29, s * 12, 6, lava, M.Neon, { light = lava, range = 40 }) end
	B.box(-150, 22, 0, 6, 5, 18, rock, M.Basalt) B.sign(-153.3, 22.5, 0, 16, 4, "VOLCANO ISLAND", -90, C(40, 24, 24), C(255, 170, 60), { both = true })
	B.spot("bfernandes", -156, 0, 9, -90)
	for i, p in { { -110, 100, 9 }, { -103, 106, 12 }, { -96, 98, 10 }, { -112, 112, 8 }, { -170, -60, 14 }, { -176, 70, 12 }, { -60, 90, 9 }, { -120, -80, 10 } } do B.rock(p[1], 0, p[2], p[3], rock, M.Basalt) end
	B.spot("alvarez", -92, 0, 110, 45)
	-- lava field with stepping stones
	B.kill(-54, -8, -155, 112, 6, 78, lava, M.Neon, { light = lava, range = 60 })
	B.hops({ { -104, 0, -122, 5 }, { -96, 0.6, -129, 4.4 }, { -88, 1.2, -136, 4 }, { -78, 1.8, -132, 4 }, { -69, 2.4, -139, 3.6 }, { -72, 3, -149, 3.4 }, { -64, 3.4, -157, 3.4 }, { -54, 3.8, -154, 3.4 }, { -45, 4.2, -160, 3.4 } }, rock2, M.Basalt, { round = true, thick = 8 })
	B.cyl(-34, -8, -166, 13, 13, rock, M.Basalt) B.spot("griezmann", -33, 5, -167, -45)
	-- the volcano: rings round a hollow shaft (72 x 72)
	local H = 104
	for i = 0, 7 do
		local h = 106 - i * 9
		local holes = { { vx - 36, vz - 36, vx + 36, vz + 36 } }
		if i == 0 then table.insert(holes, { vx - 107, vz - 6, vx - 35, vz + 6 }) end
		B.slab(vx - h, vz - h, vx + h, vz + h, (i + 1) * 13, 13, holes, i % 2 == 0 and rock or rock2, M.Basalt)
		if i > 1 then for _, s in { -1, 1 } do B.box(vx + s * 18, i * 13, vz + h + 0.1, 3, 13, 0.6, lava, M.Neon, { ghost = true }) end end
	end
	B.box(vx - 71, 12, vz, 71, 1, 12, rock, M.Basalt) -- tunnel ceiling
	-- path up the outside (three hops per ring)
	local hx, hz = vx - 60, vz + 106
	for i = 0, 7 do
		local h = 106 - i * 9
		local s = math.max(6 - i * 0.4, 3.4)
		for k = 0, 1 do B.box(vx - 40 + i * 9 + k * 8.4, i * 13 + 3.4 + k * 4.4, vz + h + s / 2, s, 1.2, s, rock2, M.Basalt, { name = "Hop" }) end
	end
	B.kill(vx, H - 5, vz, 72, 2, 72, lava, M.Neon, { light = lava, range = 60 })
	B.spot("ramos", vx + 38, H, vz + 38, -45)
	-- lava falls
	B.box(vx + 60, 26, vz + 88.3, 16, 26, 0.4, lava, M.Neon, { ghost = true })
	-- inside the volcano: the hardest climb in the game
	B.sign(vx - 107.4, 13.4, vz, 26, 5, "THE BURNING CORE", -90, C(40, 10, 10), C(255, 120, 40))
	B.kill(vx, 0, vz, 72, 1.6, 72, lava, M.Neon, { light = lava, range = 60 })
	B.box(vx - 32, 0, vz, 8, 4, 12, rock2, M.Basalt)
	local a, y = math.pi, 7.6
	local n = 0
	while y < 86 do
		n += 1
		local r = 25
		a += (n == 1 and 0.4 or 0.53)
		local rest = n % 9 == 0
		local s = rest and 4.6 or math.max(3 - n * 0.025, 2.2)
		B.hops({ { vx + math.cos(a) * r, y, vz + math.sin(a) * r, s, tag = (not rest and n % 3 ~= 0) and "Vanish" or nil } }, rest and C(200, 160, 120) or (n % 3 ~= 0 and C(255, 170, 60) or rock2), M.Basalt, { round = true, thick = 1 })
		if rest then B.spinner(vx + math.cos(a) * r, y, vz + math.sin(a) * r, 7.4, 1.5, n % 2 == 0 and 130 or -150, C(255, 60, 30)) end
		y += 2.1
	end
	B.beam(V(vx + math.cos(a + 0.48) * 25, y, vz + math.sin(a + 0.48) * 25), V(vx + math.cos(a + 0.48) * 6, y, vz + math.sin(a + 0.48) * 6), 1.6, 1, C(200, 160, 120), M.Basalt)
	B.cyl(vx, y - 2, vz, 15, 2, C(255, 200, 60), M.Metal, { light = C(255, 210, 90), range = 40 })
	B.spot("cr7", vx, y, vz, 0)
	-- lavafall cliff
	B.box(160, 0, -176, 70, 46, 30, rock, M.Basalt) B.box(176, 0, -156, 26, 46, 12, rock, M.Basalt) B.box(136, 0, -156, 18, 9, 12, rock, M.Basalt) B.box(136, 17, -156, 18, 29, 12, rock, M.Basalt) B.box(154, 20, -156, 20, 26, 12, rock, M.Basalt)
	B.kill(154, 0, -149, 20, 46, 1.4, lava, M.Neon, { light = lava, range = 50 })
	B.kill(148, 0.05, -138, 58, 0.4, 24, lava, M.Neon)
	B.wall("z", 126.5, 0, -156, 12, 46, 1, rock, M.Basalt, { { 0, 7, 9, 8 } }) -- side entrance, up high
	B.box(130.6, 9, -156, 9, 0.6, 7, rock2, M.Basalt)
	B.hops({ { 104, 3.4, -150, 4 }, { 111, 6.4, -158, 3.4 }, { 119.5, 9, -156, 3.4 } }, rock2, M.Basalt, { thick = 2 })
	B.spot("neuer", 156, 0, -157, 0)
	-- forge
	B.room(150, 0, 150, 30, 16, 90, rock2, M.Basalt, { n = { { 0, 9, 0, 10 } } }, { roofColor = rock })
	B.kill(150, 0, 148, 28, 1, 66, lava, M.Neon, { light = lava, range = 50 })
	for i = 0, 6 do
		local z, x = 118 + i * 9.6, 150 + ({ -5, 4, -3, 6, -6, 2, -2 })[i + 1]
		B.hops({ { x, 3 + (i % 2) * 1.6, z, i % 3 == 1 and 6.4 or 3.2 } }, C(130, 130, 140), M.DiamondPlate, { thick = 2 })
		if i % 3 == 1 then B.spinner(x, 3 + (i % 2) * 1.6, z, 9, 2, 150 * (i % 2 == 0 and 1 or -1), C(255, 90, 40)) end
	end
	B.box(150, 0, 188, 28, 4, 12, C(120, 120, 130), M.DiamondPlate) B.box(140, 4, 190, 5, 3, 4, C(70, 74, 84), M.Metal) B.spot("buffon", 152, 4, 189, 180)
	B.sign(150, 11, 104.6, 20, 4, "THE FORGE", 180, C(40, 24, 24), C(255, 170, 60))
	-- lava lake with a floor that keeps vanishing
	B.kill(-65, -10, 161, 190, 6, 62, lava, M.Neon, { light = lava, range = 60 })
	B.box(-150, -4, 161, 16, 4, 20, rock2, M.Basalt)
	local x, yy = -136, 1
	for i = 1, 12 do
		local z = 161 + ((i * 3) % 5 - 2) * 3.3
		B.hops({ { x, yy, z, i % 6 == 0 and 4 or 2.6, tag = i % 6 ~= 0 and "Vanish" or nil } }, i % 6 == 0 and rock2 or C(255, 170, 60), M.Basalt, { round = true, thick = 1 })
		if i % 6 == 0 then B.spinner(x, yy, z, 7, 1.5, 140, C(255, 60, 30)) end
		x += 11.4 yy += i % 2 == 0 and 2.4 or 0.6
	end
	B.box(6, yy - 9, 161, 16, 8, 18, C(200, 160, 120), M.Basalt, { light = C(255, 180, 90), range = 40 }) B.spot("r9", 8, yy - 1, 161, -90)
	for i = 1, 16 do B.rock(B.rand(-195, -70), 0, B.rand(-100, -20), B.rand(3, 8), i % 2 == 0 and rock or char, M.Basalt) end
	for i = 1, 8 do local px, pz = B.rand(-180, -70), B.rand(20, 80) B.cyl(px, 0, pz, 2.4, B.rand(9, 16), C(50, 40, 40), M.Wood) B.box(px + 2, 8, pz, 5, 0.8, 0.8, C(50, 40, 40), M.Wood, { rz = 30, rot = i * 50, ghost = true }) end
	B.star(-120, 1, 20) B.star(-60, 1, -80) B.star(100, 1, 170) B.star(-180, 1, 100)
end
