return function(Kit)
	local B = Kit.zone("beach", 0, 0, 400)
	local C, M, V = B.C, B.M, B.V
	local sand, wood = C(240, 214, 150), C(150, 104, 66)
	-- land, then a slope into the sea (sea floor at -30, water up to -2)
	B.slab(-200, -200, 200, 40, 0, 32, {}, sand, M.Sand)
	B.slab(-200, 40, 200, 200, -30, 6, {}, C(214, 190, 130), M.Sand)
	B.beam(V(0, 0, 40), V(0, -16, 70), 400, 2, sand, M.Sand)
	local function water(x, y, z, sx, sy, sz, tag) B.box(x, y, z, sx, sy, sz, C(40, 150, 200), M.SmoothPlastic, { tag = tag or "WaterFill", ghost = true, t = 0.45, noShadow = true, name = "Sea" }) end
	water(0, -30, 120, 400, 28, 160)
	for _, w in { { 0, 201, 402, 2 }, { -201, 120, 2, 162 }, { 201, 120, 2, 162 } } do B.box(w[1], -34, w[2], w[3], 60, w[4], C(90, 180, 230), M.SmoothPlastic, { t = 1, name = "Edge", noShadow = true }) end
	B.box(0, 0, -160, 22, 0.15, 80, C(200, 170, 120), M.WoodPlanks)
	-- umbrellas and towels
	for i, p in { { -30, -120 }, { -60, -100 }, { 20, -80 }, { 60, -40 }, { -20, -30 }, { 110, -130 }, { -140, -140 }, { -70, 10 }, { 20, 15 }, { 150, 10 } } do
		local col = ({ C(255, 90, 90), C(80, 170, 255), C(255, 210, 60), C(120, 220, 130) })[i % 4 + 1]
		B.cyl(p[1], 0, p[2], 0.6, 9, C(245, 245, 245)) B.cyl(p[1], 9, p[2], 11, 0.7, col, M.Fabric) B.cyl(p[1], 9.7, p[2], 7, 0.7, C(250, 250, 250), M.Fabric) B.cyl(p[1], 10.4, p[2], 3, 0.7, col, M.Fabric)
		B.box(p[1] + 4, 0, p[2], 4, 0.25, 8, col, M.Fabric, { rot = i * 23 })
	end
	B.spot("lozano", -27, 0, -118, 40)
	-- goal in the sand
	for _, x in { 52, 68 } do B.box(x, 0, -110, 0.8, 8, 0.8, C(255, 255, 255)) end
	B.box(60, 8, -110, 16.8, 0.8, 0.8, C(255, 255, 255)) B.box(60, 0, -114, 16, 8, 0.3, C(255, 255, 255), M.Fabric, { t = 0.6 })
	B.spot("ochoa", 60, 0, -108, 0)
	-- sandcastle
	local wet = C(222, 190, 124)
	B.room(-110, 0, -70, 44, 12, 40, wet, M.Sand, { e = { { 0, 8, 0, 8 } } }, { roof = false, thick = 3 })
	for _, x in { -131, -89 } do for _, z in { -89, -51 } do B.cyl(x, 0, z, 12, 20, wet, M.Sand) B.cyl(x, 20, z, 14, 2, wet, M.Sand) for i = 0, 3 do B.box(x + math.cos(i * 1.57) * 5.5, 22, z + math.sin(i * 1.57) * 5.5, 2.4, 2.4, 2.4, wet, M.Sand) end end end
	B.cyl(-112, 0, -70, 14, 16, wet, M.Sand) B.cyl(-112, 16, -70, 9, 10, wet, M.Sand) B.cyl(-112, 26, -70, 0.6, 8, C(240, 240, 240)) B.box(-109, 31, -70, 6, 3, 0.3, C(230, 50, 60), M.Fabric)
	B.spot("mitoma", -124, 0, -70, 90)
	-- pier
	for z = 24, 150, 6 do B.box(90, 3, z, 12, 0.8, 5.6, wood, M.WoodPlanks) end
	B.steps(90, 0, 14, "s", 4, 12, 1, 1.8, wood, M.WoodPlanks)
	for z = 40, 150, 22 do for _, x in { 84.5, 95.5 } do B.cyl(x, -31, z, 1.6, 38, C(110, 76, 50), M.Wood) end end
	B.box(90, 3, 160, 26, 0.8, 16, wood, M.WoodPlanks) B.ladder(104, -8, 160, 12, wood)
	B.spot("pulisic", 82, 3.8, 164, 0) B.box(81, 4.6, 168, 0.3, 0.3, 9, C(90, 60, 40), M.Wood, { ghost = true, rx = 25, rot = 0 })
	-- surf shack with loft
	B.room(140, 0, -60, 34, 18, 28, C(90, 190, 200), M.WoodPlanks, { w = { { 0, 9, 0, 9 } }, s = { { 0, 12, 3, 5 } } }, { floor = wood, roofColor = C(220, 180, 110), roofMat = M.Grass, eave = 3 })
	B.box(148, 9.4, -60, 16, 0.8, 26, wood, M.WoodPlanks) B.ladder(139, 0.2, -70, 11.8, wood)
	for i = 0, 4 do B.box(126 + i * 4.4, 0.2, -47.6, 2.6, 8, 0.6, ({ C(255, 110, 90), C(255, 220, 80), C(90, 200, 120), C(120, 130, 255), C(255, 130, 200) })[i + 1], M.SmoothPlastic, { rz = 6, rot = 0 }) end
	B.sign(122.6, 11, -60, 20, 4, "SURF SHACK", -90, C(255, 120, 90))
	B.spot("wilson", 152, 10.2, -54, -90)
	-- coconut palm (the ladder hangs from the edge of the leaves, so nothing is above your head)
	B.palm(-150, -20, 44) B.ladder(-144.4, 0, -20, 46, C(150, 110, 70))
	B.cyl(-150, 43.4, -20, 9, 1, C(90, 180, 80), M.Grass) for i = 0, 3 do B.ball(-150 + math.cos(i * 1.6) * 4, 42, -20 + math.sin(i * 1.6) * 4, 2.2, C(110, 70, 40), M.Wood, { ghost = true }) end
	B.spot("suarez", -152.4, 44.4, -20, 90)
	for _, p in { { -170, -90, 22 }, { -60, -160, 24 }, { 80, -165, 20 }, { 180, -110, 24 }, { 170, -20, 20 }, { -180, 20, 22 }, { 40, -10, 18 } } do B.palm(p[1], p[2], p[3]) end
	-- lighthouse on a rock in the sea
	local lx, lz = -150, 100
	B.cyl(lx, -30, lz, 50, 34, C(120, 116, 112), M.Slate)
	B.ladder(lx + 26, -10, lz, 16)
	for i = 0, 7 do B.cyl(lx, 4 + i * 11, lz, 21 - i * 0.6, 11, i % 2 == 0 and C(245, 245, 245) or C(220, 50, 50), M.SmoothPlastic) end
	B.cyl(lx, 92, lz, 26, 1.4, C(70, 74, 84), M.Metal) B.cyl(lx, 93.4, lz, 9, 9, C(255, 240, 170), M.Neon, { light = C(255, 240, 170), range = 60, t = 0.2 }) B.cyl(lx, 102.4, lz, 13, 3, C(200, 40, 40))
	local a, y, i = 0, 7.6, 0
	while y < 92 do
		local r = y > 74 and 15.8 or 13.4 - y * 0.018
		local s = i % 7 == 6 and 4.6 or 3.4
		if y < 90 then B.box(lx + math.cos(a) * r, y - 0.8, lz + math.sin(a) * r, s, 0.8, s, i % 7 == 6 and C(255, 210, 70) or C(160, 164, 176), M.Metal, { rot = -math.deg(a), name = "Hop" }) end
		a += 0.78 y += 4.1 i += 1
	end
	B.box(lx + math.cos(a) * 15.4, 91.6, lz + math.sin(a) * 15.4, 5, 0.8, 5, C(255, 210, 70), M.Metal, { rot = -math.deg(a), name = "Hop" })
	B.spot("kerr", lx - 8, 93.4, lz - 6, 200)
	-- shipwreck: climb the rope, drop through the hatch, find the captain's cabin
	local hx, hz, hull = -50, 130, C(104, 70, 46)
	B.box(hx, -30, hz, 78, 1.5, 30, hull, M.WoodPlanks)
	B.wall("x", hx, -28.5, hz - 14, 78, 38, 2, hull, M.WoodPlanks) B.wall("x", hx, -28.5, hz + 14, 78, 38, 2, hull, M.WoodPlanks)
	B.wall("z", hx - 38, -28.5, hz, 26, 38, 2, hull, M.WoodPlanks) B.wall("z", hx + 38, -28.5, hz, 26, 38, 2, hull, M.WoodPlanks)
	B.slab(hx - 37, hz - 13, hx + 37, hz + 13, 6, 1, { { hx + 18, hz - 5, hx + 26, hz + 3 } }, C(140, 98, 64), M.WoodPlanks)
	water(hx, -28.4, hz, 74, 33, 26, "WaterCarve")
	B.cyl(hx - 10, 6, hz, 3, 44, C(120, 84, 54), M.Wood) B.box(hx - 10, 24, hz, 1, 18, 26, C(236, 228, 206), M.Fabric, { ghost = true })
	B.ladder(hx + 10, -8, hz - 16, 20, C(200, 170, 110)) -- rope outside
	B.ladder(hx + 27, -10, hz - 1, 16, C(200, 170, 110)) -- hatch down to deck 2
	B.slab(hx - 37, hz - 13, hx + 37, hz + 13, -10, 1, { { hx - 34, hz + 4, hx - 26, hz + 12 } }, C(120, 84, 54), M.WoodPlanks)
	for k, wx in { 12, -2, -16 } do B.wall("z", hx + wx, -10, hz, 26, 15, 1, hull, M.WoodPlanks, { { k % 2 == 1 and 8 or -8, 7, 0, 8 } }) end
	B.kill(hx - 8, -10, hz + 7, 8, 0.6, 9, C(120, 220, 90)) B.kill(hx - 22, -10, hz - 5, 9, 0.6, 14, C(120, 220, 90))
	B.hops({ { hx - 9, -8.4, hz - 1, 3 } }, wood, M.WoodPlanks)
	B.ladder(hx - 25, -28.5, hz + 8, 18.5, C(200, 170, 110))
	B.wall("z", hx, -28.5, hz, 26, 17.5, 1, hull, M.WoodPlanks, { { -8, 6, 0, 8 } })
	for _, p in { { -18, 0, 6 }, { -10, 6, 7 }, { 12, 4, 7 }, { 20, -6, 6 } } do B.box(hx + p[1], -28.5, hz + p[2], p[3], p[3] - 1, p[3], C(170, 120, 74), M.WoodPlanks) end
	for _, p in { { 24, -0.5, 6 }, { -30, -1, -8 }, { -12, -14, 0 }, { 26, -14, 6 } } do B.ball(hx + p[1], p[2], hz + p[3], 1.4, C(255, 190, 90), M.Neon, { light = C(255, 180, 90), range = 32 }) end
	B.box(hx + 30, -28.5, hz + 7, 7, 4, 4, C(200, 150, 50), M.Wood)
	B.spot("drogba", hx + 30, -28.5, hz, -90)
	-- lonely island: cliffs all round, so you have to hop the buoys
	local ix, iz = 0, 172
	local rock = C(116, 110, 100)
	B.slab(ix - 24, iz - 22, ix + 24, iz + 22, 18, 5, {}, C(96, 176, 84), M.Grass)
	B.wall("x", ix, -30, iz - 20.5, 48, 43, 3, rock, M.Slate) B.wall("z", ix - 22.5, -30, iz, 38, 43, 3, rock, M.Slate) B.wall("z", ix + 22.5, -30, iz, 38, 43, 3, rock, M.Slate)
	B.wall("x", ix, -30, iz + 20.5, 48, 43, 3, rock, M.Slate, { { -14, 7, 3, 8 } }) -- the door under the water
	B.palm(ix - 8, iz + 6, 18, 18) B.palm(ix + 12, iz - 8, 15, 18)
	B.hops({ { 72, 2.6, 166, 4.4 }, { 61, 5, 160, 4 }, { 51, 8, 168, 3.6, tag = "Vanish" }, { 42, 11, 160, 3.4 }, { 32, 14.4, 168, 3, tag = "Vanish" } }, C(255, 100, 60), M.SmoothPlastic, { round = true, thick = 2 })
	for _, p in { { 72, 166 }, { 61, 160 }, { 42, 160 } } do B.cyl(p[1], -30, p[2], 1, 30, C(80, 80, 88), M.Metal, { ghost = true }) end
	B.sign(ix, 20, iz - 16, 12, 3, "LONELY ISLAND", 180, C(120, 80, 50), nil, { both = true })
	B.spot("rcarlos", ix - 4, 18, iz - 4, 180)
	-- the hidden cave inside the island
	water(ix, -20, iz, 42, 33, 36, "WaterCarve")
	B.box(ix, -30, iz, 42, 1, 38, C(80, 76, 96), M.Slate) B.box(ix, -21, iz + 17, 42, 1, 4, rock, M.Slate)
	B.kill(ix, -29, iz - 3, 42, 1, 32, C(60, 255, 190), M.Neon, { light = C(60, 255, 190), range = 40 })
	B.hops({ { -14, -21, iz + 11, 4 }, { -4, -18.6, iz + 8, 3 }, { 6, -16.2, iz + 9, 2.6, tag = "Vanish" }, { 14, -13.8, iz + 3, 2.6 }, { 14, -11.4, iz - 8, 2.4, tag = "Vanish" }, { 4, -9, iz - 13, 2.4 }, { -7, -6.6, iz - 13, 2.2, tag = "Vanish" }, { -16, -4.2, iz - 7, 2.2 }, { -16, -1.8, iz + 3, 2.2, tag = "Vanish" } }, C(255, 220, 80), M.Neon, { round = true })
	B.box(ix - 1, 0, iz + 11, 12, 1, 8, C(255, 210, 60), M.Metal, { light = C(255, 220, 120), range = 30 })
	B.spot("ronaldinho", ix + 1, 1, iz + 12, -90)
	B.star(100, 1, -90) B.star(-80, 1, -20) B.star(20, 1, -120) B.star(90, 5, 100)
end
