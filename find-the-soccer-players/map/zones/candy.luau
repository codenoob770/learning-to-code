return function(Kit)
	local B = Kit.zone("candy", -400, 0, 400)
	local C, M, V = B.C, B.M, B.V
	local pink, mint, cream, choc, red, W = C(255, 150, 200), C(150, 235, 210), C(255, 240, 214), C(110, 66, 44), C(230, 50, 70), C(255, 255, 255)
	B.slab(-200, -200, 200, 200, 0, 20, { { -150, 50, -110, 190 } }, C(178, 232, 170), M.Grass)
	B.box(110, 0, 0, 180, 0.15, 14, C(255, 206, 226), M.SmoothPlastic) B.box(10, 0, 40, 14, 0.14, 92, C(255, 206, 226), M.SmoothPlastic)
	-- candy cane gate
	for _, s in { -1, 1 } do
		for i = 0, 6 do B.cyl(160, i * 3, s * 11, 3, 3, i % 2 == 0 and red or W) end
		for i = 0, 3 do B.ball(160, 21 + math.sin(i * 0.8) * 3, s * (11 - i * 1.5), 3.2, i % 2 == 0 and W or red) end
	end
	B.sign(160, 22, 0, 18, 4, "CANDY KINGDOM", 90, C(255, 90, 160), nil, { both = true })
	B.spot("naeher", 162, 0, 15, 90)
	-- giant donut you can stand in
	for i = 0, 17 do
		local a = i / 18 * math.pi * 2
		local y = 15 + math.sin(a) * 11.5
		if y > 5 then B.ball(100 + math.cos(a) * 11.5, y, 60, 8, i % 1 == 0 and pink, nil) B.ball(100 + math.cos(a) * 11.5, y, 62.4, 7, C(226, 170, 110), nil) end
		B.box(100 + math.cos(a) * 11.5, y - 0.6, 55.8, 0.7, 2, 0.7, ({ C(255, 230, 80), C(90, 200, 255), W })[i % 3 + 1], nil, { rz = i * 50, rot = 0, ghost = true })
	end
	B.spot("kvara", 100, 0, 60, 180)
	-- gingerbread house
	local ginger = C(186, 116, 62)
	B.room(80, 0, -60, 34, 13, 28, ginger, M.SmoothPlastic, { s = { { 0, 8, 0, 9 }, { -11, 5, 4, 4 }, { 11, 5, 4, 4 } } }, { floor = cream, floorMat = M.SmoothPlastic, roofColor = W, eave = 2 })
	B.wedge(80, 14, -69, 38, 13, 18, 0, choc) B.wedge(80, 14, -51, 38, 13, 18, 180, choc)
	for i = 0, 7 do B.ball(63 + i * 4.9, 14.6, -44, 2.4, ({ red, C(90, 200, 120), C(255, 220, 80), C(90, 170, 255) })[i % 4 + 1], nil, { ghost = true }) end
	B.box(72, 0.2, -68, 8, 3, 5, W) B.ball(80, 11, -60, 1.4, C(255, 220, 160), M.Neon, { light = C(255, 220, 160), range = 26 }) B.spot("james", 90, 0.2, -68, 200)
	-- lollipops with bounce pads
	local function lolly(x, z, h, col, d) B.cyl(x, 0, z, 1.6, h, W) B.disc(x, h + d / 2, z, d, 3, col) B.disc(x, h + d / 2, z, d * 0.6, 3.3, W, nil, { ghost = true }) B.disc(x, h + d / 2, z, d * 0.3, 3.6, col, nil, { ghost = true }) end
	for _, p in { { 140, -40, 14, mint, 10 }, { 130, 30, 12, C(255, 200, 80), 9 }, { -20, 80, 16, C(170, 140, 255), 11 }, { 60, 170, 12, pink, 10 }, { -70, -170, 14, mint, 10 }, { 170, 120, 16, red, 11 } } do lolly(p[1], p[2], p[3], p[4], p[5]) end
	local function pad(x, y, z, power, d) return B.cyl(x, y, z, d or 7, 0.8, C(80, 240, 255), M.Neon, { tag = "Bounce", attr = { Power = power }, light = C(80, 240, 255), range = 14, name = "BouncePad" }) end
	B.cyl(30, 0, 120, 2, 44, W) B.cyl(30, 44, 120, 20, 3, C(255, 90, 140)) B.cyl(30, 46.6, 120, 12, 0.5, W) -- flat lolly
	pad(52, 0, 120, 98) B.cyl(44, 17, 134, 12, 1.4, mint) B.cyl(44, 0, 134, 1.4, 17, W) pad(44, 18.4, 134, 108, 5)
	B.spot("rodman", 29, 47.1, 118, 90)
	-- giant birthday cake
	local cx, cz = -40, -40
	for i, t in { { 72, pink }, { 54, cream }, { 38, C(180, 220, 255) }, { 22, pink } } do
		B.cyl(cx, (i - 1) * 14, cz, t[1], 14, t[2]) B.cyl(cx, i * 14 - 2, cz, t[1] + 1.4, 2, W)
		for k = 0, 11 do local a = k * 0.5236 B.ball(cx + math.cos(a) * (t[1] / 2 + 0.4), i * 14 - 3, cz + math.sin(a) * (t[1] / 2 + 0.4), 2.6, W, nil, { ghost = true }) end
	end
	for lv = 0, 3 do
		local r = ({ 36, 27, 19, 11 })[lv + 1]
		for k = 0, 2 do
			local a = 0.3 + lv * 1.5 + k * (8.4 / (r + 3))
			if k < 3 then B.cyl(cx + math.cos(a) * (r + 2.4), lv * 14, cz + math.sin(a) * (r + 2.4), 4.6 - lv * 0.4, 3.6 + k * 4, ({ C(255, 230, 90), C(120, 220, 160), C(150, 160, 255) })[k + 1], nil, { name = "Hop" }) end
		end
	end
	B.cyl(cx + 5, 56, cz, 1.4, 7, W) B.ball(cx + 5, 64, cz, 2, C(255, 190, 60), M.Neon, { light = C(255, 200, 80), range = 40, ghost = true })
	B.spot("morgan", cx - 3, 56, cz, 90)
	-- chocolate river and bridge
	B.box(-130, -11, 120, 40, 1, 140, choc) B.box(-130, -10, 120, 40, 5, 140, C(130, 78, 50), M.SmoothPlastic, { ghost = true, t = 0.15, reflect = 0.1 })
	B.box(-130, -0.6, 120, 40, 1, 14, cream) for _, s in { -1, 1 } do B.box(-130, 0.4, 120 + s * 6.6, 40, 2.4, 0.8, red) end
	B.beam(V(-114, 0, 176), V(-140, -10, 176), 14, 1, choc, nil)
	B.beam(V(-146, 0, 66), V(-120, -10, 66), 14, 1, choc, nil)
	B.spot("rapinoe", -130, -10, 122, 90)
	-- gumball machine: climb the gumballs, drop in from the top
	local gx, gz = -120, -110
	B.cyl(gx, 0, gz, 44, 12, red) B.cyl(gx, 12, gz, 38, 2, C(190, 30, 50))
	local glass = { t = 0.65, noShadow = true }
	B.wall("x", gx, 14, gz - 15, 31, 30, 1, C(200, 235, 255), M.Glass, {}, glass) B.wall("x", gx, 14, gz + 15, 31, 30, 1, C(200, 235, 255), M.Glass, {}, glass)
	B.wall("z", gx - 15, 14, gz, 29, 30, 1, C(200, 235, 255), M.Glass, {}, glass) B.wall("z", gx + 15, 14, gz, 29, 30, 1, C(200, 235, 255), M.Glass, {}, glass)
	B.slab(gx - 17, gz - 17, gx + 17, gz + 17, 46, 2, { { gx - 5, gz - 5, gx + 5, gz + 5 } }, red)
	B.sign(gx, 3, gz + 22.4, 14, 5, "GUMBALLS 5 COINS", 0, C(255, 220, 90), C(200, 30, 60))
	local gum = { C(255, 90, 90), C(90, 180, 255), C(255, 220, 80), C(120, 220, 120), C(200, 130, 255) }
	for i = 1, 26 do B.ball(gx + B.rand(-12, 12), 15.6, gz + B.rand(-12, 12), 3.2, gum[i % 5 + 1], nil, { ghost = true }) end
	B.hops({ { gx + 25, 4, gz + 6, 4 }, { gx + 25, 8.4, gz - 4, 4 }, { gx + 21, 12.6, gz - 12, 4 } }, gum[3], nil, { round = true, thick = 2 })
	local d, y, i = 6, 17.6, 0
	while y < 47 do
		local side, at = math.floor(d % 136 / 34), d % 34 - 17
		local s, off = 2.9, 18.6
		local x, z = (side == 0 and off or side == 1 and -at or side == 2 and -off or at), (side == 0 and at or side == 1 and off or side == 2 and -at or -off)
		B.hops({ { gx + x, y, gz + z, s, tag = i % 4 == 2 and "Vanish" or nil } }, gum[i % 5 + 1], nil, { round = true, thick = 1.6 })
		d += 10.6 y += 4.3 i += 1
	end
	B.portal(gx + 9, 14, gz + 9, V(-400 + 150, 4, 400), "OUT", C(255, 120, 190), 0) B.spot("bonmati", gx - 8, 14, gz - 8, 45)
	-- jelly maze
	local jelly = { C(255, 80, 130), C(120, 220, 90), C(255, 180, 40) }
	local at = B.maze(110, -150, 10, 7, 11, 13, 0, C(255, 120, 180), M.Glass, 77, { { "s", 1 } }, { t = 0.12 })
	local ex, ez = at(9, 2) B.spot("putellas", ex, 0, ez, -90)
	for k, c in { { 3, 2 }, { 6, 4 }, { 8, 6 }, { 4, 6 }, { 10, 4 } } do local jx, jz = at(c[1], c[2]) B.spinner(jx, 0, jz, 7, 2.4, k % 2 == 0 and 100 or -110, jelly[k % 3 + 1]) end
	local sx = at(1, 1) B.sign(sx, 13.4, -111, 12, 4, "JELLY MAZE", 0, C(200, 40, 120), nil, { both = true })
	-- cotton candy clouds: bounce higher and higher
	local cloud = C(255, 206, 236)
	local function puff(x, py, z, s) B.cyl(x, py - 2, z, s, 2, cloud, M.Fabric) for k = 0, 4 do B.ball(x + math.cos(k * 1.257) * s * 0.42, py - 2.6, z + math.sin(k * 1.257) * s * 0.42, s * 0.5, cloud, M.Fabric, { ghost = true }) end end
	pad(90, 0, 130, 110)
	local list = { { 104, 26, 140, 8 }, { 122, 50, 130, 7 }, { 116, 76, 108, 7 }, { 94, 102, 100, 6.4 }, { 74, 128, 114, 6 }, { 84, 154, 138, 6 } }
	for k, p in list do puff(p[1], p[2], p[3], p[4] + 3) if k < 6 then pad(p[1], p[2], p[3], 112, p[4] * 0.5) end end
	B.hops({ { 95, 158, 142, 2.8 }, { 106, 162, 139, 2.6, tag = "Vanish" }, { 113, 166.2, 130, 2.6 }, { 112, 170.4, 119, 2.4, tag = "Vanish" }, { 104, 174.6, 111, 2.4 } }, cloud, M.Fabric, { round = true })
	puff(92, 178, 108, 14) B.spot("henry", 90, 178, 106, 45)
	for i = 1, 12 do B.cyl(B.rand(-190, 190), 0, B.rand(150, 192), B.rand(3, 6), B.rand(2, 5), gum[i % 5 + 1], nil, { ghost = true }) end
	for _, p in { { 150, 60 }, { 60, 20 }, { -20, 20 }, { -170, -20 }, { -90, 20 }, { 20, -110 }, { 0, 180 }, { 180, -60 } } do B.tree(p[1], p[2], B.rand(14, 20), pink, cream) end
	B.star(140, 1, 90) B.star(-60, 1, 150) B.star(-170, 1, -170) B.star(20, 1, 30)
end
