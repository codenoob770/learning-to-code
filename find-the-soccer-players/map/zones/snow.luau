return function(Kit)
	local B = Kit.zone("snow", -400, 0, -400)
	local C, M, V = B.C, B.M, B.V
	local snow, ice, log = C(240, 246, 252), C(160, 215, 245), C(120, 82, 54)
	B.slab(-200, -200, 200, 200, 0, 38, { { 32, -136, 48, -124 }, { 32, -124, 96, -90 }, { -150, 124, 60, 146 } }, snow, M.Snow)
	B.box(150, 0, 0, 100, 0.15, 14, C(206, 220, 236), M.Glacier)
	-- lodge with an attic
	B.room(120, 0, 60, 44, 12, 32, log, M.Wood, { n = { { 0, 9, 0, 9 }, { -14, 7, 4, 4 }, { 14, 7, 4, 4 } } }, { floor = C(160, 112, 74), roofHoles = { { 100, 66, 106, 74 } }, roofColor = C(140, 98, 64), roofMat = M.WoodPlanks })
	B.wall("z", 98.5, 13, 60, 32, 9, 1, log, M.Wood, { { 0, 6, 2, 4 } }) B.wall("z", 141.5, 13, 60, 32, 9, 1, log, M.Wood, { { 0, 6, 2, 4 } })
	B.box(120, 13, 44.5, 44, 7, 1, log, M.Wood) B.box(120, 13, 75.5, 44, 7, 1, log, M.Wood)
	B.wedge(120, 20, 51, 48, 14, 20, 0, snow, M.Snow) B.wedge(120, 20, 69, 48, 14, 20, 180, snow, M.Snow)
	B.ladder(103, 0.2, 72, 14, log) B.box(130, 0.2, 73, 8, 6, 3, C(120, 116, 116), M.Cobblestone) B.box(130, 1, 71.4, 4, 3, 0.4, C(255, 140, 50), M.Neon, { light = C(255, 150, 70) }) B.box(134, 13, 60, 6, 3, 4, C(150, 100, 60), M.Wood)
	B.ball(120, 18, 60, 1, C(255, 200, 120), M.Neon, { light = C(255, 200, 120), range = 24 })
	B.spot("pedri", 136, 13, 68, 200)
	B.cyl(140, 0, 26, 5, 0.8, C(90, 90, 96), M.Slate) B.ball(140, 1.8, 26, 3, C(255, 140, 40), M.Neon, { ghost = true, light = C(255, 150, 60), range = 30 }) for i = 0, 2 do B.box(140 + math.cos(i * 2) * 6, 0, 26 + math.sin(i * 2) * 6, 6, 1.6, 2, log, M.Wood, { rot = -i * 115 + 90 }) end
	B.spot("havertz", 134, 0, 22, 90)
	-- igloo
	for i = 0, 4 do
		local r = math.cos(i * 0.3) * 13
		for k = 0, 13 do
			local a = k / 14 * math.pi * 2
			if not (i < 3 and (k == 0)) then B.box(130 + math.cos(a) * r, i * 3.1, -50 + math.sin(a) * r, 2.6, 3.2, r * 0.47, i % 2 == 0 and C(226, 240, 250) or C(206, 230, 246), M.Ice, { rot = -math.deg(a) }) end
		end
	end
	B.cyl(130, 14.8, -50, 13, 1.6, C(226, 240, 250), M.Ice) B.ball(130, 12, -50, 1.4, C(190, 235, 255), M.Neon, { light = C(190, 235, 255), range = 24 })
	B.box(136, 0, -50, 22, 0.1, 4, C(206, 220, 236), M.Glacier)
	B.spot("wirtz", 124, 0, -50, 90)
	-- snowmen
	for i, p in { { 40, 60 }, { 52, 70 }, { 36, 78 }, { 58, 54 }, { 64, 82 }, { 48, 92 }, { 24, 66 } } do
		B.ball(p[1], 2, p[2], 5, snow, M.Snow) B.ball(p[1], 5.4, p[2], 3.8, snow, M.Snow) B.ball(p[1], 8, p[2], 2.8, snow, M.Snow) B.box(p[1], 7.8, p[2] - 1.8, 0.4, 0.4, 1.6, C(255, 130, 30), nil, { ghost = true }) B.cyl(p[1], 9, p[2], 2.2, 1.6, C(30, 30, 36))
	end
	B.spot("odegaard", 44, 0, 74, 180)
	-- frozen pitch with a hole to climb under the ice
	B.box(64, -1, -107, 64, 1, 34, ice, M.Ice, { t = 0.35, reflect = 0.15 }) B.box(64, -16, -113, 64, 1, 46, C(120, 180, 220), M.Glacier)
	B.box(64, 0, -107, 0.6, 0.06, 34, C(230, 60, 60), nil, { ghost = true }) for _, x in { 34, 94 } do B.box(x, 0, -110, 0.6, 5, 0.6, C(230, 60, 60)) B.box(x, 0, -104, 0.6, 5, 0.6, C(230, 60, 60)) B.box(x, 5, -107, 0.6, 0.6, 6.6, C(230, 60, 60)) end
	B.ladder(33, -15, -131, 16) for i = 0, 3 do B.box(56 + i * 9, -15, i % 2 == 0 and -112 or -98, 2, 14, 18, ice, M.Ice, { t = 0.2 }) end
	B.ball(60, -6, -100, 1.4, C(150, 220, 255), M.Neon, { light = C(150, 220, 255), range = 34 })
	B.spot("kroos", 90, -15, -100, -90)
	-- the mountain: rock rings with a path winding up
	local mx, mz = -100, -60
	for i = 0, 10 do B.cyl(mx, i * 11, mz, 150 - i * 13, 11, i >= 6 and snow or (i % 2 == 0 and C(140, 146, 160) or C(156, 162, 176)), i >= 6 and M.Snow or M.Slate) end
	for i = 0, 5 do B.cyl(mx, i * 11 + 10.7, mz, 150.6 - i * 13, 0.5, snow, M.Snow) end
	local function R(lv) return (150 - lv * 13) / 2 end
	local a = 0.2
	for lv = 0, 10 do -- two ledges to climb each ring, further apart as you go up
		local r = R(lv) + 2.2
		local s = math.max(6 - lv * 0.35, 3)
		B.box(mx + math.cos(a) * r, lv * 11 + 3.2, mz + math.sin(a) * r, s, 1.4, s, C(170, 176, 190), M.Slate, { rot = -math.deg(a), name = "Hop" })
		a += (8 + lv * 0.5) / r
		B.box(mx + math.cos(a) * (r - 0.3), lv * 11 + 7.4, mz + math.sin(a) * (r - 0.3), s, 1.4, s, C(170, 176, 190), M.Slate, { rot = -math.deg(a), name = "Hop" })
		a += 0.8 + lv * 0.12
	end
	B.spot("bronze", mx + math.cos(3.4) * 44, 55.2, mz + math.sin(3.4) * 44, 90)
	B.box(mx, 121, mz, 2, 10, 2, log, M.Wood) B.box(mx + 3.4, 126, mz, 6, 4, 0.4, C(230, 60, 60), M.Fabric, { ghost = true })
	B.spot("gmuller", mx - 6, 121, mz, 90)
	-- floating ice over the peak
	local y, b, r = 125, 1.2, 12
	for i = 1, 17 do
		B.hops({ { mx + math.cos(b) * r, y, mz + math.sin(b) * r, i % 6 == 0 and 4 or 2.8, tag = i % 3 == 1 and "Vanish" or nil } }, i % 3 == 1 and C(120, 200, 255) or ice, M.Ice, { thick = 1.4 })
		b += 12.4 / r y += 4.2 r += 0.5
	end
	B.box(mx + math.cos(b) * (r + 3), y - 2, mz + math.sin(b) * (r + 3), 12, 2, 12, snow, M.Snow, { light = C(190, 235, 255), range = 30 })
	B.spot("mhamm", mx + math.cos(b) * (r + 3), y, mz + math.sin(b) * (r + 3), 0)
	-- ski lift: chairs hanging on a cable
	local s0, s1 = V(72, 10, 20), V(-14, 56, 6)
	for _, p in { { s0, 26 }, { s1, 72 } } do B.box(p[1].X, 0, p[1].Z + 5, 2, p[2], 2, C(90, 94, 106), M.Metal) end
	B.beam(V(74, 25, 20), V(-16, 71, 6), 0.4, 0.4, C(40, 42, 50), M.Metal, { ghost = true })
	B.box(76, 0, 20, 10, 4.6, 12, log, M.WoodPlanks) B.steps(86.6, 0, 20, "w", 4, 10, 1, 1.4, log, M.WoodPlanks)
	for i = 0, 9 do
		local t = i / 9
		local x, cy, z = 66 + (-12 - 66) * t, 8 + (54 - 8) * t, 20 - 14 * t
		B.box(x, cy - 0.8, z, 4, 0.8, 4.6, i % 2 == 0 and C(230, 70, 70) or C(60, 130, 230), M.SmoothPlastic, { name = "Hop" }) B.box(x + 2.2, cy, z, 0.4, 2.4, 4.6, C(60, 64, 76), M.Metal, { ghost = true }) B.box(x, cy, z + 2.4, 0.3, 14, 0.3, C(60, 64, 76), M.Metal, { ghost = true })
	end
	B.box(-21, 56, 6, 10, 1.4, 12, log, M.WoodPlanks) B.box(-21, 0, 6, 3, 56, 3, C(90, 94, 106), M.Metal) B.spot("vandijk", -22, 57.4, 4, 90)
	-- frozen cave behind the mountain, then spinning ice
	B.room(-186, 0, -150, 26, 14, 60, C(150, 190, 220), M.Glacier, { s = { { 0, 9, 0, 9 } }, e = { { -20, 9, 0, 9 } } }, { floor = C(190, 225, 245), floorMat = M.Ice })
	B.ball(-186, 11, -150, 1.6, C(150, 220, 255), M.Neon, { light = C(150, 220, 255), range = 44 }) for i = 0, 5 do B.wedge(-195 + (i % 2) * 18, 9, -174 + i * 9, 2, 5, 2, i * 40, ice, M.Ice, { ghost = true }) end
	B.spot("wambach", -194, 0.2, -146, 90)
	B.room(-104, 0, -170, 140, 20, 26, C(150, 190, 220), M.Glacier, { w = { { 0, 9, 0, 9 } } }, { floor = nil })
	B.kill(-94, 0.1, -170, 116, 0.6, 24, C(40, 120, 220), M.Neon, { light = C(80, 170, 255), range = 40 })
	for i = 0, 8 do
		local x = -148 + i * 11.6
		B.hops({ { x, 2.4 + (i % 3) * 1.2, -170 + ((i * 7) % 5 - 2) * 3, i % 3 == 2 and 6 or 3.2 } }, ice, M.Ice, { round = true, thick = 2 })
		if i % 3 == 2 then B.spinner(x, 2.4 + (i % 3) * 1.2, -170 + ((i * 7) % 5 - 2) * 3, 10, 1.6, i % 2 == 0 and 100 or -120, C(200, 240, 255)) end
	end
	B.box(-41, 0, -170, 12, 5, 20, C(200, 230, 250), M.Snow) B.ball(-44, 11, -170, 1.6, C(150, 220, 255), M.Neon, { light = C(150, 220, 255), range = 40 })
	B.spot("lewandowski", -39, 5, -170, -90)
	-- deep crack in the ice
	B.kill(-45, -37, 135, 210, 3, 22, C(30, 60, 140), M.Neon, { light = C(70, 130, 255), range = 60 })
	B.slab(-150, 124, 30, 146, 0, 1.4, {}, C(200, 232, 250), M.Ice, { t = 0.25 }) -- frozen over, so you must go through it
	for i = 0, 3 do B.box(56 - i * 5, -4 - i * 4, 135, 6, 2, 12, ice, M.Ice) end
	for i = 0, 5 do B.ball(20 - i * 32, -5, 126 + (i % 2) * 18, 1.4, C(150, 220, 255), M.Neon, { light = C(150, 220, 255), range = 40, ghost = true }) end
	local x, yy = 30, -15
	for i = 1, 15 do
		local z = 135 + ((i * 3) % 5 - 2) * 3.3
		B.hops({ { x, yy, z, i % 5 == 0 and 4 or 2.6, tag = i % 5 ~= 0 and "Vanish" or nil } }, i % 5 == 0 and snow or C(120, 200, 255), M.Ice, { thick = 1.2 })
		if i % 5 == 0 then B.spinner(x, yy, z, 7, 1.6, 110, C(200, 240, 255)) end
		x -= 11 yy += (i % 3 - 1) * 1.6
	end
	B.box(-143, yy - 3, 135, 13, 3, 16, snow, M.Snow, { light = C(150, 220, 255), range = 40 }) B.spot("beckenbauer", -145, yy, 135, 90)
	B.sign(66, 2, 135, 12, 4, "DEEP CRACK. DON'T FALL!", 90, C(40, 80, 150), nil, { both = true })
	for i = 1, 34 do
		local tx, tz = B.rand(-190, 190), B.rand(-190, 190)
		if (tx - mx) ^ 2 + (tz - mz) ^ 2 > 8600 and math.abs(tz) > 14 and not (tz > 112 and tz < 158) and not (tx > 90 and tz > 14 and tz < 90) and not (tx > 20 and tz < -80 and tz > -146) and not (tx > 105 and tz > -75 and tz < -20) and not (tz < -140 and tx < -20) and not (tx > 10 and tx < 80 and tz > 0 and tz < 100) and not (tx < 30 and tz > -4 and tz < 30) then
			B.cyl(tx, 0, tz, 2, 5, log, M.Wood) for k = 0, 2 do B.cyl(tx, 4 + k * 4.4, tz, 12 - k * 3.4, 4.4, k == 2 and snow or C(50, 110, 84), M.Grass, { ghost = k > 0 }) end
		end
	end
	B.star(170, 1, 60) B.star(0, 1, 60) B.star(100, 1, -170) B.star(-150, 1, 180)
end
