return function(Kit)
	local B = Kit.zone("jungle", -400, 0, 0)
	local C, M, V = B.C, B.M, B.V
	local stone, moss, bark = C(140, 138, 122), C(98, 124, 82), C(96, 66, 42)
	B.slab(-200, -200, 200, 200, 0, 20, {}, C(72, 140, 66), M.Grass)
	B.box(140, 0, 0, 120, 0.15, 14, C(150, 120, 80), M.Ground) B.box(20, 0, 40, 14, 0.14, 94, C(150, 120, 80), M.Ground) B.box(-10, 0, -10, 180, 0.13, 12, C(150, 120, 80), M.Ground)
	B.sign(165, 3, 14, 14, 5, "LOST JUNGLE", 90, C(90, 60, 36), C(200, 255, 140), { both = true }) B.cyl(165, 0, 14, 1.4, 3, bark, M.Wood)
	B.spot("casemiro", 162, 0, 20, 90)
	-- big rooted tree
	B.cyl(100, 0, 90, 14, 54, bark, M.Wood) B.ball(100, 62, 90, 46, C(52, 128, 54), M.Grass, { ghost = true }) B.ball(114, 54, 98, 28, C(64, 146, 62), M.Grass, { ghost = true })
	for i = 0, 7 do local a = i * 0.785 + 0.2 B.beam(V(100 + math.cos(a) * 5, 10, 90 + math.sin(a) * 5), V(100 + math.cos(a) * 19, 0.6, 90 + math.sin(a) * 19), 3, 5, bark, M.Wood) end
	B.spot("osimhen", 100 + math.cos(2.95) * 12, 0, 90 + math.sin(2.95) * 12, -90)
	-- treehouse
	B.cyl(90, 0, -90, 8, 40, bark, M.Wood) B.ball(90, 50, -90, 40, C(60, 140, 58), M.Grass, { ghost = true })
	B.room(90, 23, -90, 30, 11, 26, C(166, 118, 76), M.WoodPlanks, { s = { { 8, 7, 0, 8 }, { -7, 7, 3, 4 } } }, { floor = C(140, 96, 60), roofColor = C(120, 80, 50) })
	B.box(90, 22, -90, 32, 1, 40, C(140, 96, 60), M.WoodPlanks) B.ladder(98, 0, -69, 24, C(150, 110, 70))
	B.ladder(106, 23, -74, 14, C(150, 110, 70)) B.box(104, 35, -75.5, 4, 0.8, 5, C(140, 96, 60), M.WoodPlanks)
	B.spot("valverde", 82, 23.2, -96, 45)
	B.button(82, 35, -94, "jungle", 1, C(255, 220, 60))
	-- waterfall and the cave behind it
	B.box(0, 0, -180, 130, 56, 28, stone, M.Slate) B.box(-42, 0, -158, 46, 48, 18, stone, M.Slate) B.box(42, 0, -158, 46, 44, 18, stone, M.Slate) B.box(0, 18, -158, 38, 34, 18, stone, M.Slate)
	B.box(0, 0, -147.6, 30, 52, 1.2, C(150, 220, 255), M.Glass, { ghost = true, t = 0.25, light = C(150, 220, 255) }) B.box(0, 0.2, -132, 50, 0.3, 28, C(70, 160, 220), M.Glass, { ghost = true, t = 0.2 })
	B.box(10, 0, -112, 7, 0.4, 14, C(180, 230, 255), M.Glass, { ghost = true, t = 0.3 })
	B.spot("hegerberg", -10, 0, -162, 0) B.button(13, 0, -162, "jungle", 2, C(255, 220, 60))
	-- temple
	local tx, tz = -90, 50
	for i = 0, 4 do
		local s, h = 84 - i * 14, 9
		local col = i % 2 == 0 and stone or C(156, 152, 134)
		if i == 0 then
			B.slab(tx - s / 2, tz - s / 2, tx + s / 2, tz + s / 2, 11, 11, { { tx - 42, tz - 7, tx - 6, tz + 7 } }, col, M.Cobblestone)
			B.box(tx - 24, 10, tz, 36, 1, 14, col, M.Cobblestone)
		else B.box(tx, 2 + i * 9, tz, s, 9, s, col, M.Cobblestone) end
		B.box(tx, 1.4 + (i + 1) * 9, tz, s + 0.6, 0.6, s + 0.6, moss, M.Grass, { ghost = true })
	end
	B.steps(tx + 60, 0, tz, "w", 31, 12, 1.52, 1.62, C(170, 164, 144), M.Cobblestone)
	B.cyl(tx, 47, tz, 3, 9, stone, M.Cobblestone) B.ball(tx, 58, tz, 5, C(255, 210, 70), M.Neon, { light = C(255, 210, 70), range = 40 })
	B.spot("mane", tx - 5, 47, tz + 5, 45)
	B.gate(tx - 42, 0, tz, 2, 10, 14, "jungle", C(90, 230, 160), M.Neon, "3 HIDDEN BUTTONS OPEN THIS DOOR", -90)
	B.ball(tx - 20, 8.6, tz, 1.2, C(120, 255, 180), M.Neon, { light = C(120, 255, 180), range = 26 })
	-- behind the door: stairs down to a kill-floor run
	B.spot("cruyff", tx - 11, 0, tz, -90)
	for i, z in { -4.5, 4.5, -4.5 } do B.spinner(tx - 36 + i * 6, 0, tz + z * 0.6, 7, 3, i % 2 == 0 and 110 or -110, C(90, 230, 160)) end
	-- temple maze
	local at = B.maze(-90, 150, 7, 7, 11, 15, 0, C(128, 132, 108), M.Cobblestone, 41, { { "n", 6 } })
	local ex, ez = at(4, 4) B.spot("eusebio", ex, 0, ez, 180)
	local bx, bz = at(1, 7) B.button(bx, 0, bz, "jungle", 3, C(255, 220, 60))
	B.sign(at(6, 1), 15.4, 111.5, 14, 4, "TEMPLE MAZE", 180, C(70, 80, 50), nil, { both = true })
	-- the tallest tree: climb the vines
	local qx, qz, vine = 20, -60, C(70, 150, 60)
	B.cyl(qx, 0, qz, 12, 118, bark, M.Wood)
	for _, l in { { 24, 40 }, { 58, 44 }, { 92, 48 } } do for i = 0, 3 do B.ball(qx + math.cos(i * 1.57 + l[1]) * 18, l[1] + 9, qz + math.sin(i * 1.57 + l[1]) * 18, 17, C(50, 126 + i * 8, 52), M.Grass, { ghost = true }) end end
	local function limb(a, y) B.box(qx + math.cos(a) * 9.6, y - 1, qz + math.sin(a) * 9.6, 9, 1, 5, bark, M.Wood, { rot = -math.deg(a) }) end
	local function vineAt(a, y, h) B.ladder(qx + math.cos(a) * 7.2, y, qz + math.sin(a) * 7.2, h, vine) end
	vineAt(0, 0, 24) limb(0.7, 24) vineAt(1.5, 27, 24) limb(2.2, 52) vineAt(3.0, 55, 22) limb(3.7, 78) vineAt(4.5, 81, 22) limb(5.2, 104)
	B.hops({ { qx + 13, 108, qz - 5, 3 }, { qx + 14, 112.2, qz + 4.4, 3 } }, vine, M.Grass)
	B.cyl(qx, 116, qz, 22, 1.4, C(90, 170, 70), M.Grass) B.spot("etoo", qx - 6, 117.4, qz - 5, 45)
	-- golden nest high above: tiny leaves, most of them fall
	local a, y, r = 0.4, 121, 15
	for i = 1, 20 do
		B.hops({ { qx + math.cos(a) * r, y, qz + math.sin(a) * r, i % 5 == 0 and 3.4 or 2.3, tag = i % 5 ~= 0 and "Vanish" or nil, color = i % 5 == 0 and C(255, 200, 60) or nil } }, C(120, 210, 80), M.Grass, { round = true, thick = 0.7 })
		a += 13.6 / r y += 4.3 r = 15 + i * 0.35
	end
	local nx, nz = qx + math.cos(a) * (r + 3), qz + math.sin(a) * (r + 3)
	B.cyl(nx, y - 1.6, nz, 12, 1.6, C(255, 200, 50), M.Metal, { light = C(255, 210, 80), range = 40 })
	for i = 0, 9 do if i ~= 5 and i ~= 6 and i ~= 7 then local b = a + i * 0.628 B.ball(nx + math.cos(b) * 6, y + 0.4, nz + math.sin(b) * 6, 2.6, C(230, 170, 40), M.Metal, { ghost = true }) end end
	B.spot("pele", nx, y, nz, 0)
	-- giant stone head
	local gx, gz = -160, -80
	B.box(gx, 0, gz, 44, 22, 44, stone, M.Slate) B.box(gx, 32, gz, 44, 34, 44, stone, M.Slate) B.box(gx - 14, 22, gz, 16, 10, 44, stone, M.Slate) B.box(gx + 8, 22, gz - 17, 28, 10, 10, stone, M.Slate) B.box(gx + 8, 22, gz + 17, 28, 10, 10, stone, M.Slate)
	for _, s in { -1, 1 } do B.ball(gx + 21, 50, gz + s * 10, 9, C(90, 255, 190), M.Neon, { light = C(90, 255, 190), range = 30 }) B.box(gx + 21, 56, gz + s * 10, 6, 3, 13, moss, M.Slate) end
	B.box(gx + 24, 36, gz, 8, 14, 7, stone, M.Slate) for i = -2, 2 do B.box(gx + 21, 30, gz + i * 4.4, 2, 2, 3.4, C(230, 226, 206), M.Slate) end
	B.hops({ { gx + 56, 4, gz + 26, 6 }, { gx + 48, 8, gz + 18, 5 }, { gx + 52, 12, gz + 7, 4 }, { gx + 43, 16, gz - 1, 4 }, { gx + 33, 19.6, gz + 5, 3.6 } }, C(156, 152, 134), M.Cobblestone, { thick = 2 })
	for _, p in { { 56, 26, 2 }, { 48, 18, 6 }, { 52, 7, 10 }, { 43, -1, 14 }, { 33, 5, 17.6 } } do B.cyl(gx + p[1], 0, gz + p[2], 3, p[3], stone, M.Cobblestone) end
	B.spot("vinicius", gx + 2, 22, gz + 4, 90)
	for i = 1, 46 do
		local x, z = B.rand(-190, 190), B.rand(-190, 190)
		local free = math.abs(z) > 22 and not (x > -145 and x < -25 and z > -2 and z < 196) and not (x > -190 and x < -90 and z > -110 and z < -40) and (x - qx) ^ 2 + (z - qz) ^ 2 > 1300 and (x - 100) ^ 2 + (z - 90) ^ 2 > 900 and (x - 90) ^ 2 + (z + 90) ^ 2 > 1000 and not (math.abs(x) < 72 and z < -100)
		if free then if i % 3 == 0 then B.palm(x, z, B.rand(18, 30)) else B.tree(x, z, B.rand(20, 38), C(50 + i, 128 + i % 5 * 8, 54), bark) end end
	end
	for i = 1, 16 do B.ball(B.rand(-60, 190), 1, B.rand(100, 190), B.rand(3, 6), C(60, 150, 70), M.Grass, { ghost = true }) end
	B.star(60, 1, 60) B.star(-20, 1, 20) B.star(140, 1, -140) B.star(-160, 1, 0)
end
