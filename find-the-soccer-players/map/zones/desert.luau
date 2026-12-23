return function(Kit)
	local B = Kit.zone("desert", 400, 0, 0)
	local C, M, V = B.C, B.M, B.V
	local sand, block, dark = C(236, 200, 128), C(222, 184, 112), C(172, 132, 78)
	-- holes: quicksand cave (needs a way in) under the south
	B.slab(-200, -200, 200, 200, 0, 38, { { -60, 118, 100, 176 } }, sand, M.Sand)
	B.slab(-60, 118, 100, 176, 0, 4, { { -46, 140, -30, 156 } }, sand, M.Sand)
	B.box(-150, 0, 0, 100, 0.15, 14, C(200, 160, 96), M.Ground)
	-- tents
	for i, p in { { -140, -34, C(210, 70, 60) }, { -112, -44, C(60, 130, 190) }, { -84, -34, C(230, 170, 60) } } do
		for _, s in { -1, 1 } do B.wedge(p[1] + s * 5, 0, p[2], 18, 12, 10, s * -90, p[3], M.Fabric, { name = "Tent" }) end
	end
	B.cyl(-112, 0, -22, 5, 0.8, C(90, 90, 96), M.Slate) B.ball(-112, 1.6, -22, 2.6, C(255, 140, 40), M.Neon, { ghost = true, light = C(255, 150, 60) })
	B.spot("kim", -120, 0, -20, 0)
	-- oasis
	B.cyl(-100, 0, 80, 46, 0.4, C(110, 180, 90), M.Grass) B.cyl(-100, 0.2, 80, 30, 0.4, C(60, 170, 220), M.Glass, { ghost = true, t = 0.15 })
	for i = 0, 5 do B.palm(-100 + math.cos(i * 1.05) * 20, 80 + math.sin(i * 1.05) * 20, 18 + i * 1.5) end
	B.spot("gavi", -88, 0.4, 94, 200)
	-- cactus field
	for i = 0, 34 do
		local x, z = -150 + (i % 7) * 15 + B.rand(-3, 3), -172 + math.floor(i / 7) * 16 + B.rand(-3, 3)
		if i ~= 17 then
			local h = B.rand(7, 13)
			B.cyl(x, 0, z, 2.6, h, C(70, 150, 80), M.Grass, { tag = "Kill" })
			if i % 2 == 0 then B.box(x + 2.4, h * 0.45, z, 3, 1.4, 1.4, C(70, 150, 80), M.Grass, { tag = "Kill" }) B.box(x + 3.4, h * 0.45, z, 1.4, 4, 1.4, C(70, 150, 80), M.Grass, { tag = "Kill" }) end
		end
	end
	B.spot("davies", -150 + 3 * 15, 0, -172 + 2 * 16, 0)
	-- great pyramid (hollow at the bottom)
	local px, pz = 60, 10
	for i = 0, 15 do
		local h = 74 - i * 4.4
		local col = i % 2 == 0 and block or C(230, 194, 124)
		if i < 5 then B.slab(px - h, pz - h, px + h, pz + h, (i + 1) * 5, 5, i < 4 and { { px - 50, pz - 50, px + 50, pz + 50 }, i < 2 and { px - 75, pz - 5, px - 49, pz + 5 } or nil } or {}, col, M.Sandstone)
		else B.box(px, i * 5, pz, h * 2, 5, h * 2, col, M.Sandstone) end
	end
	B.box(px, 80, pz, 7, 1, 7, C(255, 210, 70), M.Metal, { light = C(255, 210, 90), range = 40 })
	B.spot("benzema", px, 81, pz, -90)
	for _, s in { -1, 1 } do B.box(px - 78, 0, pz + s * 9, 6, 16, 6, dark, M.Sandstone) B.ball(px - 78, 18, pz + s * 9, 4, C(255, 150, 50), M.Neon, { light = C(255, 160, 70) }) end
	-- inside: long hallway, chamber, then the secret tomb
	B.box(px, 0, pz, 100, 0.3, 100, dark, M.Sandstone)
	for _, s in { -1, 1 } do B.wall("x", px - 14, 0.3, pz + s * 5.6, 72, 19.6, 1.2, block, M.Sandstone, s == 1 and { { 30, 7, 0, 8 } } or {}) end
	B.wall("z", px + 22, 0.3, pz, 12, 19.6, 1.2, block, M.Sandstone)
	for i = 0, 3 do B.ball(px - 56 + i * 24, 8.6, pz + (i % 2 == 0 and 4.4 or -4.4), 1.4, C(255, 170, 70), M.Neon, { light = C(255, 170, 70), range = 26 }) end
	B.spot("hakimi", px + 17, 0.3, pz - 1, -90)
	-- side passage (south) goes round to the tomb
	B.wall("x", px, 0.3, pz + 20, 100, 19.6, 1.2, block, M.Sandstone, { { -44, 7, 0, 8 } })
	for i, x in { 6, -6, -18, -30 } do B.spinner(px + x, 0.3, pz + 12.6, 12, 4, i % 2 == 0 and 120 or -130, C(255, 120, 50)) end
	B.slab(px - 49, pz + 21, px + 49, pz + 49, 0.9, 0.6, {}, C(255, 110, 40), M.Neon, { tag = "Kill" })
	B.hops({ { px - 44, 1.6, pz + 24, 7 }, { px - 34, 3, pz + 30, 3.4 }, { px - 23, 4, pz + 36, 3, tag = "Vanish" }, { px - 12, 5, pz + 31, 3 }, { px - 1, 6, pz + 37, 2.8, tag = "Vanish" }, { px + 10, 7, pz + 32, 2.8 }, { px + 21, 8, pz + 38, 2.6, tag = "Vanish" } }, block, M.Sandstone)
	B.box(px + 38, 0.9, pz + 35, 20, 7, 26, C(255, 205, 70), M.Metal) B.spinner(px + 34, 7.9, pz + 38, 9, 2.4, 160, C(255, 60, 60))
	B.box(px + 43, 7.9, pz + 35, 5, 7, 12, C(230, 180, 50), M.Metal) B.ball(px + 40, 18, pz + 30, 1.6, C(255, 220, 120), M.Neon, { light = C(255, 220, 120), range = 40 })
	B.spot("salah", px + 43, 7.9, pz + 26, -45)
	-- red canyon
	local red, red2 = C(196, 96, 58), C(214, 120, 70)
	for i = 0, 3 do
		B.box(110, i * 14, -186, 170 - i * 8, 14, 26 - i * 4, i % 2 == 0 and red or red2, M.Slate)
		B.box(110, i * 14, -122, 150 - i * 14, 14, 24 - i * 5, i % 2 == 0 and red2 or red, M.Slate)
	end
	B.hops({ { 60, 5, -136, 5 }, { 71, 9.4, -140, 4 }, { 82, 13.6, -137, 4 }, { 94, 17.6, -142, 4 }, { 104, 22, -150, 4 }, { 115, 26, -157, 4 }, { 126, 28, -162, 5 } }, red2, M.Slate, { thick = 2 })
	B.box(140, 27, -166, 16, 2, 16, red, M.Slate) B.box(140, 0, -170, 10, 27, 8, red, M.Slate)
	B.spot("bale", 143, 29, -166, 0)
	-- giant stone arch with stones to climb
	local ax, az = 150, 120
	B.box(ax - 26, 0, az, 18, 88, 18, red, M.Slate) B.box(ax + 26, 0, az, 18, 88, 18, red2, M.Slate) B.box(ax, 88, az, 70, 14, 18, red, M.Slate) B.box(ax, 82, az, 18, 6, 14, red2, M.Slate)
	local pts, i, y = {}, 0, 3
	while y < 99 do -- wrap round the left leg, two stones on each side
		local side, k = math.floor(i / 2) % 4, i % 2
		local s = math.max(3.4 - i * 0.05, 2.2)
		local off = 9 + s / 2
		local at = k == 0 and -off or 0
		local x, z = (side == 0 and off or side == 1 and -at or side == 2 and -off or at), (side == 0 and at or side == 1 and off or side == 2 and -at or -off)
		table.insert(pts, { ax - 26 + x, y, az + z, s, tag = i % 6 == 4 and "Vanish" or nil, color = i % 6 == 4 and C(255, 170, 110) or nil })
		y += 4.3 i += 1
	end
	B.hops(pts, red2, M.Slate)
	B.spot("modric", ax + 30, 102, az, -90)
	-- quicksand: sink through and land in the cave below
	B.box(-38, -3, 148, 16, 2.8, 16, C(206, 164, 96), M.Sand, { ghost = true, name = "Quicksand" })
	B.sign(-38, 3, 160, 14, 4, "DANGER! QUICKSAND", 180, C(150, 60, 40), nil, { both = true }) B.cyl(-38, 0, 160, 1, 3, dark, M.Wood)
	local cave = C(150, 110, 80)
	B.slab(-60, 118, 100, 176, -37, 2, {}, C(60, 40, 40), M.Slate)
	B.box(-38, -37, 148, 26, 9, 46, cave, M.Slate) -- landing (top -28)
	B.ball(-46, -12, 150, 1.6, C(255, 190, 90), M.Neon, { light = C(255, 190, 90), range = 46 })
	B.ladder(-45, -28, 155, 30) -- climbs back out through the quicksand
	B.kill(38, -36.8, 147, 122, 2, 57, C(90, 30, 120), M.Neon, { light = C(150, 70, 220), range = 50 })
	B.hops({ { -19, -26, 140, 4 }, { -9, -23.6, 134, 3.4 }, { 1, -21, 130, 3.4, tag = "Vanish" }, { 11, -18, 127, 3 } }, cave, M.Slate)
	B.box(22, -20, 125, 12, 3, 12, cave, M.Slate) B.spot("platini", 24, -17, 124, -90)
	B.ball(22, -8, 126, 1.6, C(255, 190, 90), M.Neon, { light = C(255, 190, 90), range = 40 })
	-- the invisible path: it is drawn on the wall!
	local path = { { 26, 137 }, { 26, 143 }, { 26, 149 }, { 32, 149 }, { 38, 149 }, { 44, 149 }, { 44, 143 }, { 44, 137 }, { 50, 137 }, { 56, 137 }, { 62, 137 }, { 62, 143 }, { 62, 149 }, { 62, 155 }, { 62, 161 }, { 68, 161 }, { 74, 161 } }
	for k, p in path do
		if k % 5 ~= 4 then B.box(p[1], -18, p[2], 4.4, 1, 4.4, C(255, 255, 255), M.Glass, { t = 0.985, noShadow = true, name = "InvisiblePath", tag = "SecretPath" }) end
		B.box(-6 + p[1] * 0.4, -22 + (165 - p[2]) * 0.32, 175.4, 2, 1.7, 0.6, C(255, 220, 120), M.Neon, { ghost = true })
	end
	B.box(84, -21, 160, 14, 4, 20, C(255, 205, 70), M.Metal, { light = C(255, 220, 120), range = 40 }) B.spot("zidane", 86, -17, 162, -90)
	for i = 1, 14 do B.rock(B.rand(-190, -20), 0, B.rand(100, 116), B.rand(3, 8), C(214, 170, 104), M.Sandstone) end
	for _, p in { { 170, 40, 26 }, { 184, -20, 34 }, { -180, 160, 30 }, { -20, 188, 24 }, { 180, 184, 26 } } do B.ball(p[1], -p[3] * 0.3, p[2], p[3] * 1.4, C(240, 206, 136), M.Sand) end
	B.star(-60, 1, -60) B.star(-150, 1, 110) B.star(170, 1, -60) B.star(10, 1, 100)
end
