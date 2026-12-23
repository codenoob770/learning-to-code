return function(Kit)
	local B = Kit.zone("caves", 0, -150, -150)
	local C, M, V = B.C, B.M, B.V
	local rock, rock2, pur, blu, grn = C(74, 66, 92), C(92, 80, 112), C(170, 90, 255), C(80, 190, 255), C(90, 255, 190)
	B.slab(-180, -230, 180, 230, 0, 40, { { 56, -50, 160, 50 }, { -166, 24, -20, 206 }, { 46, 128, 134, 206 } }, rock, M.Slate)
	B.box(0, -44, 0, 360, 4, 460, rock, M.Slate) B.box(0, 62, 0, 364, 4, 464, rock, M.Slate)
	B.wall("x", 0, 0, -231, 364, 62, 2, rock2, M.Slate) B.wall("x", 0, 0, 231, 364, 62, 2, rock2, M.Slate) B.wall("z", -181, 0, 0, 460, 62, 2, rock2, M.Slate) B.wall("z", 181, 0, 0, 460, 62, 2, rock2, M.Slate)
	local function crystal(x, y, z, h, col, o) B.box(x, y, z, h * 0.28, h, h * 0.28, col, M.Neon, { rot = B.rand(0, 90), rx = B.rand(-16, 16), rz = B.rand(-16, 16), light = col, range = h * 3 + 12, bright = 1.4, ghost = o, t = 0.1 }) end
	for i = 1, 44 do
		local x, z = B.rand(-174, 174), B.rand(-224, 224)
		local bad = (x > 50 and x < 166 and z > -56 and z < 56) or (x > -172 and x < -14 and z > 18) or (x > 40 and x < 140 and z > 80) or (math.abs(x) < 24 and z < 20) or (x < -30 and z < -40)
		if not bad then crystal(x, 0, z, B.rand(5, 13), ({ pur, blu, grn })[i % 3 + 1]) end
		B.wedge(B.rand(-174, 174), 46, B.rand(-224, 224), B.rand(4, 9), 16, B.rand(4, 9), i * 40, rock2, M.Slate, { ghost = true })
	end
	for _, z in { -190, -120, -50, 10 } do for _, s in { -1, 1 } do crystal(s * 20, 0, z, 9, z % 20 == 0 and pur or blu) end end
	B.portal(0, 0, -180, V(-42, 4, -324), "BACK TO THE CITY", C(255, 210, 120), 0)
	-- mine carts
	for _, z in { -124, -116 } do B.box(90, 0, z, 160, 0.5, 0.6, C(120, 120, 128), M.Metal) end for i = 0, 26 do B.box(12 + i * 6, 0, -120, 2, 0.25, 12, C(96, 66, 42), M.Wood) end
	for _, x in { 60, 78, 120 } do B.box(x, 2, -120, 12, 5, 8, C(110, 100, 100), M.Metal) for _, wx in { -4, 4 } do for _, s in { -1, 1 } do B.disc(x + wx, 1.6, -120 + s * 4, 2.6, 0.6, C(50, 50, 56), M.Metal) end end crystal(x, 7, -120, 5, x == 78 and grn or pur, true) end
	B.spot("casillas", 69, 0.3, -120, 180) B.sign(24, 4, -110, 10, 3.4, "MINE CARTS", 180, C(90, 64, 40), C(255, 210, 120), { both = true })
	-- broken rails above the dark hole
	B.kill(108, -38, 0, 104, 3, 100, C(60, 20, 110), M.Neon, { light = C(120, 60, 220), range = 60 })
	local wood = C(130, 92, 60)
	B.beam(V(54, 0.2, -10), V(70, 1, -10), 2.4, 1, wood, M.WoodPlanks) B.beam(V(79, 1, -6), V(92, 3, 0), 1.8, 1, wood, M.WoodPlanks) B.beam(V(101, 4, 2), V(104, 6, 15), 1.6, 1, wood, M.WoodPlanks) B.beam(V(113, 6, 19), V(126, 8, 16), 1.6, 1, wood, M.WoodPlanks) B.beam(V(134, 9, 10), V(134, 11, -6), 1.4, 1, wood, M.WoodPlanks)
	for i, p in { { 126, 12, -14, 2.6 }, { 116, 13, -20, 2.6 } } do B.hops({ { p[1], p[2], p[3], p[4], tag = i == 2 and "Vanish" or nil } }, wood, M.WoodPlanks) end
	B.box(104, 10, -26, 9, 3, 9, wood, M.WoodPlanks, { light = blu, range = 24 }) B.spot("bellingham", 104, 13, -27, 90)
	B.sign(50, 3, -20, 12, 4, "RAILS CLOSED. DANGER!", -90, C(170, 60, 40), nil, { both = true })
	-- crystal maze
	local at = B.maze(-100, -130, 12, 14, 11, 16, 0, C(96, 74, 140), M.Glacier, 1234, { { "e", 13 } })
	local ex, ez = at(3, 3) B.spot("xavi", ex, 0, ez, 90)
	for k, c in { { 10, 12 }, { 8, 9 }, { 5, 11 }, { 3, 7 }, { 6, 4 }, { 10, 5 }, { 2, 2 }, { 11, 2 } } do local jx, jz = at(c[1], c[2]) if k % 2 == 0 then B.spinner(jx, 0, jz, 7.4, 2.4, k % 4 == 0 and 120 or -120, pur) end crystal(jx + 3.4, 9, jz + 3.4, 5, ({ pur, blu, grn })[k % 3 + 1], true) end
	local ox, oz = at(12, 13) B.sign(ox + 6.6, 16.4, oz, 12, 4, "CRYSTAL MAZE", 90, C(60, 40, 110), nil, { both = true })
	-- glowing lake
	B.kill(-93, -14, 115, 146, 6, 182, C(40, 230, 220), M.Neon, { light = C(60, 230, 220), range = 60 })
	local x, z, y, dirz = -28, 36, 1.2, 1
	B.sign(-14, 3, 30, 12, 4, "GLOWING LAKE: NO SWIMMING", 90, C(30, 90, 110), nil, { both = true })
	for i = 1, 23 do
		local rest = i % 6 == 0
		B.hops({ { x, y, z, rest and 4.4 or math.max(3.2 - i * 0.03, 2.4), tag = (i % 6 == 2 or i % 6 == 4) and "Vanish" or nil } }, rest and blu or (i % 2 == 0 and C(255, 140, 240) or pur), M.Glass, { round = true, thick = 5 })
		if rest then B.spinner(x, y, z, 7.6, 1.6, 130, C(255, 80, 160)) end
		z += dirz * 12.2
		y += i % 3 == 0 and 2.6 or 1
		if (dirz == 1 and z > 192) or (dirz == -1 and z < 38) then z -= dirz * 12.2 x -= 12.6 dirz = -dirz else x -= i % 2 == 0 and 1.6 or -1.2 end
	end
	B.cyl(x, y - 7, z, 10, 7, C(255, 220, 110), M.Neon, { light = C(255, 220, 120), range = 40 }) B.spot("neymar", x, y, z, 0)
	-- the two hands: needs two players
	for _, s in { -1, 1 } do
		local hx = 90 + s * 44
		B.box(hx, 0, 98, 9, 1, 10, C(236, 190, 150), M.SmoothPlastic) for i = 0, 3 do B.box(hx - 3.4 + i * 2.3, 0, 90.6, 1.8, 1, 6, C(236, 190, 150)) end B.box(hx - s * 5.6, 0, 99, 3, 1, 5, C(236, 190, 150))
		B.button(hx, 1, 98, "hands", s == -1 and 1 or 2, C(255, 210, 70), 6)
	end
	B.wall("x", 90, 0, 124, 96, 62, 2, rock2, M.Slate, { { 0, 12, 0, 12 } }) B.wall("z", 43, 0, 168, 88, 62, 2, rock2, M.Slate) B.wall("z", 137, 0, 168, 88, 62, 2, rock2, M.Slate) B.box(90, 0, 209, 96, 62, 6, rock2, M.Slate)
	B.gate(90, 0, 124, 12, 12, 1.4, "hands", C(255, 200, 80), M.Neon, "TWO PLAYERS, TWO HANDS, SAME TIME!", 180)
	B.kill(90, -16, 167, 88, 4, 78, C(255, 90, 60), M.Neon, { light = C(255, 110, 70), range = 60 })
	local list = { { 90, 1, 133, 4 }, { 80, 3, 141, 2.8 }, { 69, 5, 146, 2.6, tag = "Vanish" }, { 60, 7.4, 155, 2.6 }, { 57, 10, 167, 2.6, tag = "Vanish" }, { 64, 13, 177, 4 }, { 76, 15, 182, 2.4, tag = "Vanish" }, { 88, 17.4, 180, 2.4 }, { 100, 20, 184, 2.4, tag = "Vanish" }, { 112, 22.6, 180, 4 }, { 122, 25, 170, 2.4, tag = "Vanish" }, { 122, 28, 158, 2.4 }, { 113, 31, 149, 2.4, tag = "Vanish" }, { 102, 34, 153, 2.4 } }
	B.hops(list, C(255, 200, 110), M.Glass, { thick = 1.4 }) for _, k in { 6, 10 } do B.spinner(list[k][1], list[k][2], list[k][3], 7.4, 1.6, 140, C(255, 60, 60)) end
	B.box(90, 32, 162, 11, 3, 11, C(255, 205, 70), M.Metal, { light = C(255, 220, 120), range = 50 }) B.spot("maradona", 89, 35, 163, 45)
	B.star(0, 1, -90) B.star(120, 1, -170) B.star(0, 1, 60)
end
