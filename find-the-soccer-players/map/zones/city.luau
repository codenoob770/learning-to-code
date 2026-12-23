return function(Kit)
	local B = Kit.zone("city", 0, 0, -400)
	local C, M, V = B.C, B.M, B.V
	B.slab(-200, -200, 200, 200, 0, 20, {}, C(150, 152, 158), M.Concrete)
	B.box(0, 0, 0, 24, 0.15, 400, C(62, 64, 72), M.Asphalt) B.box(0, 0.02, 0, 400, 0.15, 24, C(62, 64, 72), M.Asphalt)
	for i = -9, 9 do
		if math.abs(i) > 0 then
			B.box(0, 0.16, i * 20, 0.8, 0.05, 9, C(250, 215, 70), M.SmoothPlastic, { ghost = true })
			B.box(i * 20, 0.18, 0, 9, 0.05, 0.8, C(250, 215, 70), M.SmoothPlastic, { ghost = true })
		end
	end
	-- a solid building with windows
	local function building(x, z, sx, sz, h, color, mat)
		B.box(x, 0, z, sx, h, sz, color, mat or M.Concrete)
		for y = 6, h - 8, 11 do
			B.box(x, y, z, sx + 0.3, 5, sz - 6, C(150, 205, 240), M.Glass, { ghost = true, noShadow = true })
			B.box(x, y, z, sx - 6, 5, sz + 0.3, C(150, 205, 240), M.Glass, { ghost = true, noShadow = true })
		end
		B.box(x, h, z, sx, 0.4, sz, C(110, 112, 120), M.Concrete)
	end
	-- bus stop
	B.box(24, 0.2, 150, 1, 8, 14, C(160, 210, 240), M.Glass, { t = 0.4 }) B.box(20.5, 8.2, 150, 9, 0.6, 15, C(220, 60, 60)) B.box(22, 0.2, 150, 2.4, 1.8, 10, C(150, 100, 60), M.Wood)
	B.cyl(17, 0, 160, 0.6, 9, C(60, 60, 70), M.Metal) B.sign(17, 8, 160, 5, 3, "BUS 10", -90, C(40, 90, 210), nil, { both = true })
	B.spot("rashford", 19, 0, 146, -90)
	-- street cage
	B.box(75, 0, 140, 56, 0.25, 38, C(70, 120, 190), M.SmoothPlastic)
	local fence = { t = 0.45 }
	B.wall("x", 75, 0, 121, 56, 9, 0.5, C(60, 62, 70), M.DiamondPlate, {}, fence) B.wall("x", 75, 0, 159, 56, 9, 0.5, C(60, 62, 70), M.DiamondPlate, {}, fence)
	B.wall("z", 47, 0, 140, 38, 9, 0.5, C(60, 62, 70), M.DiamondPlate, { { 0, 9, 0, 9 } }, fence) B.wall("z", 103, 0, 140, 38, 9, 0.5, C(60, 62, 70), M.DiamondPlate, {}, fence)
	for _, x in { 51, 99 } do B.box(x, 0.2, 135, 0.6, 6, 0.6, C(255, 255, 255)) B.box(x, 0.2, 145, 0.6, 6, 0.6, C(255, 255, 255)) B.box(x, 6.2, 140, 0.6, 0.6, 10.6, C(255, 255, 255)) end
	B.spot("kimmich", 80, 0.25, 134, -45)
	-- pizza shop
	B.room(-50, 0, 140, 36, 12, 30, C(222, 90, 60), M.Brick, { e = { { 0, 8, 0, 9 } }, s = { { -8, 10, 3, 5 }, { 8, 10, 3, 5 } } }, { floor = C(235, 225, 205), floorMat = M.Marble, roofColor = C(90, 40, 34) })
	B.box(-58, 0.2, 143, 2, 3.6, 22, C(120, 74, 44), M.Wood) B.box(-66, 0.2, 140, 3, 8, 14, C(90, 90, 100), M.Metal) B.box(-64.4, 3, 140, 0.4, 3, 8, C(255, 130, 40), M.Neon, { light = C(255, 140, 60) })
	B.cyl(-42, 0.2, 146, 6, 3, C(200, 40, 40)) B.cyl(-42, 0.2, 134, 6, 3, C(200, 40, 40))
	B.sign(-31.6, 9.4, 140, 24, 5, "GOAL-DEN PIZZA", 90, C(255, 225, 120), C(200, 40, 30))
	B.spot("palmer", -61.4, 0.2, 146, 90)
	-- alley with dumpster and fire escape
	building(-139, 90, 38, 60, 52, C(180, 130, 104), M.Brick) building(-85, 90, 38, 60, 60, C(150, 96, 86), M.Brick)
	B.wall("x", -112, 0, 62, 16, 14, 2, C(120, 110, 108), M.Brick)
	B.box(-115, 0, 72, 7, 5.5, 5, C(40, 120, 80), M.Metal) B.box(-115, 5.5, 71.6, 7.4, 0.5, 5.6, C(30, 90, 60), M.Metal)
	B.spot("bsilva", -114, 0, 66.4, 90)
	for i, s in { 1, -1, 1, -1, 1 } do -- fire escape: balconies on the right-hand building, ladders between them
		local y = (i - 1) * 12
		B.box(-107, y + 11, 88, 6, 0.8, 22, C(80, 84, 96), M.DiamondPlate)
	end
	B.ladder(-111, 0, 95, 14) B.ladder(-111, 11.8, 81, 14) B.ladder(-111, 23.8, 95, 14) B.ladder(-111, 35.8, 81, 14) B.ladder(-111, 47.8, 95, 14)
	B.spot("saka", -80, 60.4, 100, -90)
	-- apartment you can walk into
	B.room(60, 0, 56, 44, 13, 44, C(236, 214, 170), M.Plaster, { w = { { 0, 9, 0, 9 } }, s = { { -10, 7, 4, 5 }, { 10, 7, 4, 5 } } }, { floor = C(150, 104, 70), roofHoles = { { 66, 38, 78, 60 } }, roofColor = C(170, 120, 84), roofMat = M.WoodPlanks })
	B.steps(72, 0.2, 63, "n", 14, 10, 1, 1.7, C(130, 90, 60), M.Wood)
	B.room(60, 14, 56, 44, 13, 44, C(236, 214, 170), M.Plaster, { s = { { -10, 7, 4, 5 }, { 10, 7, 4, 5 } }, n = { { 0, 8, 4, 5 } } }, { roofColor = C(110, 60, 50) })
	B.box(46, 14, 40, 10, 2, 7, C(80, 130, 220), M.Fabric) B.box(46, 16, 37, 8, 1, 2, C(255, 255, 255), M.Fabric)
	B.wall("z", 58, 14, 48, 26, 12, 1, C(250, 236, 200), M.Plaster, { { -6, 7, 0, 9 } })
	B.spot("foden", 46, 14, 66, 180)
	-- billboard
	for _, x in { -72, -44 } do B.box(x, 0, 36, 2, 30, 2, C(90, 92, 100), M.Metal) end
	B.box(-58, 30, 34, 40, 1, 8, C(90, 92, 100), M.DiamondPlate) B.sign(-58, 31, 31.5, 40, 18, "THE WORLD IS YOURS", 0, C(250, 120, 40), nil, { both = true })
	B.ladder(-37, 0, 36, 32) B.spot("pogba", -72, 31, 35.5, 0)
	-- crane (the ladder stands in front of the top floor, so nothing is above your head)
	local yel = C(250, 195, 40)
	B.box(150, 0, 61.5, 14, 3, 17, C(150, 150, 156), M.Concrete) B.box(150, 3, 60, 5, 115, 5, yel, M.Metal) B.ladder(150, 3, 66, 118)
	B.box(150, 118, 58, 12, 1.2, 10, yel, M.DiamondPlate) B.box(150, 118, 64, 2, 1.2, 2, yel, M.DiamondPlate) B.box(150, 119.2, 55, 5, 14, 4, yel, M.Metal)
	B.beam(V(144, 119.2, 60), V(44, 119.2, 60), 2.6, 1.4, yel, M.Metal) B.beam(V(156, 119.2, 60), V(190, 119.2, 60), 6, 2, yel, M.Metal)
	B.box(182, 110, 60, 10, 8, 8, C(120, 120, 126), M.Concrete)
	B.box(43, 118, 60, 6, 1.2, 6, yel, M.DiamondPlate) B.box(43, 90, 60, 0.4, 28, 0.4, C(50, 50, 56), M.Metal)
	B.spot("rooney", 43, 119.2, 60, 90)
	-- rooftop run from the alley roofs to the clock tower
	building(-150, 40, 26, 24, 63, C(120, 134, 160)) building(-150, -40, 30, 40, 66, C(200, 180, 150), M.Brick)
	B.hops({ { -101, 64, 56, 4 }, { -112, 67, 48, 4 }, { -124, 66, 43, 4 } }, C(250, 130, 60), M.WoodPlanks)
	B.hops({ { -150, 65, 20, 4 }, { -146, 67, 8, 3 }, { -152, 69, -4, 3 } }, C(250, 130, 60), M.WoodPlanks)
	building(-120, -160, 50, 40, 60, C(160, 120, 130), M.Brick)
	B.hops({ { -146, 68, -69, 3 }, { -138, 70, -80, 3 }, { -128, 72, -90, 2.6 }, { -134, 73, -102, 2.6 }, { -124, 71, -113, 2.6 }, { -120, 68, -125, 3 } }, C(250, 130, 60), M.WoodPlanks)
	B.box(-40, 0, -150, 30, 84, 30, C(214, 196, 160), M.Limestone) -- clock tower
	for _, r in { 0, 90, 180, 270 } do
		local a = math.rad(r)
		B.disc(-40 + math.sin(a) * 15.2, 72, -150 + math.cos(a) * 15.2, 18, 0.6, C(252, 250, 240), M.SmoothPlastic, { rot = r, ghost = true })
		B.box(-40 + math.sin(a) * 15.7, 72, -150 + math.cos(a) * 15.7, 1, 7, 0.4, C(20, 20, 24), M.SmoothPlastic, { rot = r, ghost = true })
	end
	B.box(-40, 84, -150, 36, 1.5, 36, C(150, 110, 80), M.Limestone)
	B.hops({ { -88, 64, -150, 3 }, { -78, 68, -144, 2.6 }, { -69, 72, -152, 2.6 }, { -62, 76.4, -145, 2.4 }, { -61.6, 80.8, -155, 2.4 } }, C(250, 130, 60), M.WoodPlanks)
	for _, x in { -52, -28 } do for _, z in { -162, -138 } do B.box(x, 85.5, z, 3, 12, 3, C(214, 196, 160), M.Limestone) end end
	B.box(-40, 97.5, -150, 34, 2, 34, C(150, 110, 80), M.Limestone) B.wedge(-40, 99.5, -158, 30, 16, 14, 0, C(60, 130, 120), M.Slate) B.wedge(-40, 99.5, -142, 30, 16, 14, 180, C(60, 130, 120), M.Slate)
	B.ball(-40, 92, -150, 6, C(230, 180, 60), M.Metal)
	B.spot("beckham", -48, 85.5, -142, 0)
	-- the tallest skyscraper: little ledges all the way up
	local sx, sz, H = 110, -130, 232
	B.box(sx, 0, sz, 40, H, 40, C(70, 90, 130), M.Glass) B.box(sx, 0, sz, 41, 8, 41, C(50, 56, 80), M.Marble)
	for y = 20, H - 10, 22 do B.box(sx, y, sz, 40.4, 1.2, 40.4, C(180, 210, 250), M.Neon, { ghost = true, noShadow = true }) end
	B.box(sx, H, sz, 14, 10, 14, C(90, 110, 150), M.Metal) B.cyl(sx, H + 10, sz, 5, 12, C(200, 205, 220), M.Metal) B.cyl(sx, H + 22, sz, 7, 1, C(255, 70, 70), M.Neon, { light = C(255, 80, 80) })
	local y, i = 4, 0
	while y < H - 2 do -- four ledges on every side, one of them on the corner
		local size = math.max(4.6 - i * 0.045, 2.4)
		local off = 20 + size / 2
		local side, at = math.floor(i / 4) % 4, -off + (i % 4) * off / 2
		local x, z = (side == 0 and at or side == 1 and off or side == 2 and -at or -off), (side == 0 and off or side == 1 and -at or side == 2 and -off or at)
		B.box(sx + x, y - 1, sz + z, size, 1, size, i % 8 == 6 and C(255, 90, 90) or C(230, 236, 250), M.Metal, { tag = i % 8 == 6 and "Vanish" or nil, name = "Hop" })
		y += 4.4
		i += 1
	end
	B.hops({ { sx + 9.5, H + 5, sz, 3.4 } }, C(230, 236, 250), M.Metal) B.hops({ { sx + 4.5, H + 14.4, sz, 2.4 }, { sx, H + 18.6, sz + 4.6, 2.4 } }, C(230, 236, 250), M.Metal)
	B.spot("ibra", sx, H + 23, sz, 0)
	-- brick warehouse: one wall is fake
	B.room(40, 0, -60, 50, 18, 40, C(170, 84, 66), M.Brick, { n = { { 14, 8, 0, 10 } } }, { floor = C(100, 100, 106), floorMat = M.Concrete, roofColor = C(90, 92, 100) })
	B.box(54, 0, -79.5, 8, 10, 0.98, C(170, 84, 66), M.Brick, { ghost = true, name = "FakeWall" })
	for _, p in { { 24, -50, 6 }, { 24, -50, 5, 5 }, { 31, -48, 6 }, { 58, -48, 7 } } do B.box(p[1], (p[4] or 0) + 0.2, p[2], p[3], p[3] - 1, p[3], C(180, 130, 80), M.WoodPlanks) end
	B.ball(40, 15, -60, 1.6, C(255, 200, 120), M.Neon, { light = C(255, 200, 120), range = 40 })
	B.spot("iniesta", 28, 0.2, -62, 90)
	-- park and more houses
	B.box(80, 0, -20 - 185, 0.1, 0.1, 0.1, C(0, 0, 0), M.Neon, { ghost = true, t = 1 })
	building(170, -30, 40, 28, 74, C(128, 150, 180)) building(170, 140, 36, 60, 48, C(220, 160, 120), M.Brick) building(-60, -60, 50, 50, 40, C(110, 140, 150)) building(170, -170, 34, 40, 90, C(150, 120, 170)) building(40, -165, 40, 44, 70, C(196, 170, 120), M.Brick)
	building(-170, 160, 40, 50, 36, C(120, 160, 140)) building(-90, 36 - 60, 0.1, 0.1, 12, C(120, 160, 140))
	-- way down to the caves
	B.room(-60, 0, 76, 20, 13, 20, C(90, 70, 54), M.Wood, { e = { { 0, 10, 0, 10 } } }, { roofColor = C(70, 54, 40) })
	B.portal(-62, 0, 76, V(0, -146, -300), "CRYSTAL CAVES", C(150, 110, 255), 90)
	B.sign(-49.6, 10.2, 76, 16, 3.4, "OLD MINE", 90, C(60, 44, 30), C(255, 210, 120))
	for i = 0, 6 do for _, s in { -1, 1 } do if i ~= 3 then B.lamp(s * 15, 175 - i * 55) end end end
	for _, p in { { 34, 100 }, { 34, 24 }, { -20, 100 }, { -24, -30 }, { 20, -110 }, { -84, -110 }, { 80, -100 }, { 110, 24 } } do B.tree(p[1], p[2], B.rand(13, 18)) end
	for _, c in { { 8, 90, C(220, 50, 50) }, { -8, 40, C(60, 120, 220) }, { 8, -70, C(250, 200, 50) }, { -8, -120, C(80, 190, 110) } } do -- parked cars
		B.box(c[1], 1, c[2], 6, 2.6, 13, c[3]) B.box(c[1], 3.6, c[2] + 0.5, 5.4, 2.4, 7, C(170, 210, 235), M.Glass)
		for _, wx in { -3, 3 } do for _, wz in { -4, 4 } do B.disc(c[1] + wx, 1.4, c[2] + wz, 2.8, 0.8, C(30, 30, 34), nil, { rot = 90 }) end end
	end
	B.star(0, 1, 60) B.star(-20, 1, -100) B.star(140, 1, 10) B.star(90, 1, -170)
end
