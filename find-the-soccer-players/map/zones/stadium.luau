return function(Kit)
	local B = Kit.zone("stadium", 0, 0, 0)
	local C, M, V = B.C, B.M, B.V
	local W = C(245, 245, 245)
	B.slab(-200, -200, 200, 200, 0, 20, {}, C(176, 178, 184), M.Concrete)
	-- roads to the other scenes
	for _, r in { { 0, -160, 26, 80 }, { 0, 165, 26, 70 }, { -165, 0, 70, 26 }, { 165, 0, 70, 26 } } do
		B.box(r[1], 0, r[2], r[3], 0.15, r[4], C(120, 122, 132), M.Cobblestone)
	end
	-- pitch
	for i = 0, 9 do B.box(-67.5 + i * 15, 0, 0, 15, 0.3, 96, i % 2 == 0 and C(74, 170, 74) or C(62, 150, 64), M.Grass) end
	local function line(x, z, sx, sz) B.box(x, 0.3, z, sx, 0.06, sz, W, M.SmoothPlastic, { ghost = true, noShadow = true }) end
	line(0, -46, 146, 0.8) line(0, 46, 146, 0.8) line(-73, 0, 0.8, 92) line(73, 0, 0.8, 92) line(0, 0, 0.8, 92)
	for _, s in { -1, 1 } do
		line(s * 56, -20, 34, 0.8) line(s * 56, 20, 34, 0.8) line(s * 39, 0, 0.8, 40)
	end
	for i = 0, 23 do
		local a = i / 24 * math.pi * 2
		B.box(math.cos(a) * 14, 0.3, math.sin(a) * 14, 0.8, 0.06, 3.8, W, M.SmoothPlastic, { rot = -math.deg(a), ghost = true, noShadow = true })
	end
	-- goals (open towards the middle)
	for _, s in { -1, 1 } do
		local x = s * 73
		B.box(x, 0.3, -11, 0.8, 9, 0.8, W) B.box(x, 0.3, 11, 0.8, 9, 0.8, W) B.box(x, 9.3, 0, 0.8, 0.8, 22.8, W)
		local net = { t = 0.65, name = "Net", noShadow = true }
		B.box(x + s * 6, 0.3, 0, 0.3, 9, 22, W, M.Fabric, net)
		B.box(x + s * 3, 0.3, -11, 6, 9, 0.3, W, M.Fabric, net) B.box(x + s * 3, 0.3, 11, 6, 9, 0.3, W, M.Fabric, net)
		B.box(x + s * 3, 9.2, 0, 6, 0.3, 22, W, M.Fabric, net)
		B.box(x + s * 3.4, 0.3, 0, 4.6, 8, 20, W, M.SmoothPlastic, { t = 1, ghost = true, tag = "GoalBox", attr = { Side = s } })
	end
	-- boards round the pitch
	local cols = { C(220, 50, 60), C(40, 90, 210), C(250, 180, 40), C(140, 70, 210) }
	local words = { "FIND THEM ALL!", "GOAAAL!", "CO-OP = MORE FUN", "WHO IS THE GOAT?" }
	for i, z in { -38, -22, 22, 38 } do
		for _, s in { -1, 1 } do B.sign(s * 82, 0, z, 15, 3, words[i], s == 1 and -90 or 90, cols[i], nil, { both = true }) end
	end
	-- stands
	local seat = { C(214, 48, 60), C(240, 240, 240) }
	for i = 0, 9 do
		local col = seat[i % 3 == 2 and 2 or 1]
		B.box(0, 0, -(58 + i * 4), 140, 2 + i * 2, 4, col, M.SmoothPlastic)
		for _, s in { -1, 1 } do B.box(s * 38, 0, 58 + i * 4, 64, 2 + i * 2, 4, col, M.SmoothPlastic) end
		for _, s in { -1, 1 } do B.box(s * (90 + i * 4), 0, 0, 4, 2 + i * 2, 90, col, M.SmoothPlastic) end
		for _, x in { -40, 0, 40 } do B.box(x, 0, -(56.6 + i * 4), 5, 1 + i * 2, 1.4, C(150, 152, 160), M.Concrete) end
		for _, x in { -40, 40 } do B.box(x, 0, 56.6 + i * 4, 5, 1 + i * 2, 1.4, C(150, 152, 160), M.Concrete) end
		for _, s in { -1, 1 } do B.box(s * (88.6 + i * 4), 0, 0, 1.4, 1 + i * 2, 5, C(150, 152, 160), M.Concrete) end
	end
	-- north roof with ladder outside
	B.box(0, 34, -80, 150, 1.2, 48, C(60, 66, 84), M.Metal)
	for _, x in { -68, 68 } do B.box(x, 0, -100, 3, 34, 3, C(80, 84, 100), M.Metal) B.box(x, 0, -58, 3, 34, 3, C(80, 84, 100), M.Metal) end
	B.ladder(30, 0, -105, 38)
	B.sign(0, 35.2, -56.5, 60, 8, "FIND THE SOCCER PLAYERS", 0, C(20, 60, 40), C(255, 225, 80), { both = true })
	-- tunnel in the south stand to the locker room
	B.box(0, 9.5, 78, 12, 1, 44, C(90, 94, 110), M.Concrete)
	B.sign(0, 10.5, 57, 12, 3, "LOCKER ROOM", 180, C(20, 30, 60))
	B.room(0, 0, 113, 46, 12, 26, C(230, 232, 238), M.SmoothPlastic, { n = { { 0, 10, 0, 9 } } }, { floor = C(70, 110, 170), floorMat = M.SmoothPlastic })
	for i = 0, 6 do B.box(-20 + i * 5, 0.2, 124, 4, 7, 2, C(40, 90, 190), M.Metal) end
	B.box(0, 0.2, 116, 14, 1.6, 3, C(180, 130, 80), M.Wood)
	B.ball(0, 9, 113, 1.6, C(255, 250, 230), M.Neon, { light = C(255, 250, 230), range = 40 })
	-- floodlights with ladders
	for _, sx in { -1, 1 } do
		for _, sz in { -1, 1 } do
			local x, z = sx * 104, sz * 80
			B.box(x, 0, z, 4, 76, 4, C(110, 114, 126), M.Metal)
			B.ladder(x, 0, z + 8, 78)
			B.box(x, 76, z, 14, 1.4, 14, C(70, 74, 88), M.Metal)
			B.box(x - sx * 6.4, 77.4, z, 1.2, 9, 13, C(255, 252, 235), M.Neon, { light = C(255, 250, 230), range = 60 })
		end
	end
	-- giant scoreboard with a hidden ledge behind
	B.box(-134, 24, 0, 2, 26, 60, C(24, 26, 36), M.Metal)
	B.sign(-132.7, 26, 0, 46, 22, "HOME 0 : 0 AWAY", 90, C(12, 14, 22), C(255, 200, 40), { tag = "Scoreboard" })
	for _, z in { -22, 22 } do B.box(-134, 0, z, 2, 24, 2, C(80, 84, 100), M.Metal) end
	B.box(-139, 23, 0, 8, 1, 30, C(60, 64, 80), M.Metal)
	B.beam(V(-109, 77.4, -76), V(-134, 50.2, -28), 1.3, 0.8, C(40, 42, 52), M.Metal) -- tightrope from a floodlight
	B.spot("yashin", -139, 24, 8, -90)
	-- goal vault behind the east stand
	B.room(144, 0, 0, 24, 14, 24, C(210, 160, 40), M.Metal, { e = { { 0, 9, 0, 10 } } }, { floor = C(60, 50, 30), thick = 2 })
	B.gate(155, 0, 0, 2, 10, 9, "vault", C(255, 205, 60), M.Neon)
	B.sign(156.4, 11, 0, 16, 5, "GOAL VAULT: score 5 goals to open", 90, C(40, 30, 10), C(255, 220, 90))
	B.ball(142, 11, 0, 1.6, C(255, 230, 150), M.Neon, { light = C(255, 220, 120), range = 24 })
	B.spot("haaland", 139, 0.2, 0, 90)
	-- the plaza
	B.cyl(0, 0, 160, 34, 2, C(200, 202, 210), M.Marble) B.cyl(0, 1.6, 160, 30, 0.6, C(80, 170, 240), M.Glass, { ghost = true })
	B.cyl(0, 2, 160, 7, 8, C(200, 202, 210), M.Marble) B.ball(0, 13, 160, 6, W, M.Marble) B.cyl(0, 9.6, 160, 14, 0.8, C(200, 202, 210), M.Marble)
	B.spot("rodri", 0, 0, 182, 180)
	B.box(60, 1.5, 140, 8, 4, 4, C(230, 60, 50)) B.box(60, 0, 140, 6, 1.5, 3, C(60, 60, 60)) B.cyl(60, 5.5, 140, 0.5, 5, W) B.cyl(60, 10, 140, 10, 0.8, C(255, 220, 80), M.Fabric)
	B.sign(60, 6.4, 142.2, 7, 2, "HOT DOGS", 0, C(255, 220, 80), C(200, 40, 40), { both = true })
	B.spot("tmuller", 67, 0, 142, 0)
	for _, s in { -1, 1 } do for i = 0, 3 do B.lamp(s * 18, -112 - i * 24) if i < 3 then B.lamp(s * 24, 130 + i * 24) end end end
	for _, p in { { 40, 170 }, { -40, 170 }, { -80, 140 }, { 100, 170 }, { 170, 60 }, { 170, -60 }, { -170, 60 }, { -170, 110 }, { 60, -150 }, { 110, -130 }, { 160, -160 }, { -90, -130 }, { -60, -170 }, { 130, 120 } } do B.tree(p[1], p[2], B.rand(16, 24)) end
	for _, s in { { 0, -184, "GOAL CITY", 180 }, { 0, 190, "SAMBA BEACH", 0 }, { -186, 20, "LOST JUNGLE", -90 }, { 186, 20, "GOLDEN DESERT", 90 } } do
		B.sign(s[1] + (s[1] == 0 and 22 or 0), 4, s[2], 16, 4, s[3], s[4], C(30, 80, 50), nil, { both = true })
		B.cyl(s[1] + (s[1] == 0 and 22 or 0), 0, s[2], 1, 4, C(90, 70, 50), M.Wood)
	end
	-- subs' bench
	B.box(-24, 0.2, -53, 22, 1.6, 2.4, C(40, 90, 200)) B.box(-24, 0.2, -54.8, 22, 6, 0.6, C(200, 220, 240), M.Glass, { t = 0.4 })
	B.spot("grealish", 4, 0.3, 8, 0) B.spot("pickford", 70, 0.3, 0, -90) B.spot("giroud", -24, 1.8, -52.8, 0)
	B.spot("kelly", 20, 20, -94, 0) B.spot("rice", -85, 0, 22, 90) B.spot("emartinez", 12, 0.2, 119, 180)
	B.spot("alisson", -40, 35.2, -80, 0) B.spot("kane", 104, 77.4, -80, -90)
	B.star(40, 1, 30) B.star(-50, 1, -30) B.star(60, 1, 160) B.star(-150, 1, 60)
end
