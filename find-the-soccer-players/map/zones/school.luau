return function(Kit)
	local B = Kit.zone("school", 400, 0, 400)
	local C, M, V = B.C, B.M, B.V
	local brick, wall, tile = C(196, 100, 74), C(250, 240, 214), C(222, 226, 232)
	B.slab(-200, -200, 200, 200, 0, 38, { { 30, -10, 60, 8 }, { 30, 8, 150, 40 } }, C(104, 176, 92), M.Grass)
	B.slab(29, 7, 151, 41, 0, 1.6, {}, C(104, 176, 92), M.Grass) -- lid over the basement
	B.box(-120, 0, 0, 160, 0.15, 14, C(190, 190, 196), M.Concrete) B.box(-52, 0, -10, 24, 0.16, 34, C(190, 190, 196), M.Concrete)
	-- main building: corridor in the middle, three rooms each side
	B.slab(-40, -50, 70, 10, 0.2, 0.2, { { 34, -8, 58, 6 } }, tile, M.Marble)
	local win = function(list) local o = {} for _, x in list do table.insert(o, { x, 9, 4, 5 }) end return o end
	B.wall("x", 15, 0.2, -49.5, 110, 13, 1, brick, M.Brick, win({ -44, -30, -8, 6, 28, 42 }))
	B.wall("x", 15, 0.2, 9.5, 110, 13, 1, brick, M.Brick, win({ -44, -30, -8, 6 }))
	B.wall("z", -39.5, 0.2, -20, 58, 13, 1, brick, M.Brick, { { 0, 10, 0, 10 } })
	B.wall("x", 15, 0.2, -26, 108, 13, 1, wall, M.Plaster, { { -36, 7, 0, 9 }, { 0, 7, 0, 9 }, { 36, 7, 0, 9 } })
	B.wall("x", 15, 0.2, -14, 108, 13, 1, wall, M.Plaster, { { -36, 7, 0, 9 }, { 0, 7, 0, 9 }, { 26, 7, 0, 9 } })
	for _, x in { -3, 33 } do B.wall("z", x, 0.2, -37.7, 22.4, 13, 1, wall, M.Plaster) B.wall("z", x - (x == 33 and 2 or 0), 0.2, -2.2, 22.4, 13, 1, wall, M.Plaster) end
	B.slab(-41, -51, 71, 11, 14.2, 1, { { -30, -48, -24, -42 } }, C(150, 84, 70), M.Concrete)
	for i = 0, 4 do B.box(-30 + i * 22, 12.6, -20, 8, 0.4, 2, C(255, 252, 240), M.Neon, { light = C(255, 250, 235), range = 26, ghost = true }) end
	for _, r in { { -21, -38 }, { 15, -38 }, { 51, -38 }, { -21, -2 }, { 13, -2 } } do B.box(r[1], 12.6, r[2], 8, 0.4, 2, C(255, 252, 240), M.Neon, { light = C(255, 250, 235), range = 26, ghost = true }) end
	for _, r in { { -21, -34 }, { 15, -34 }, { 51, -34 }, { -21, -2 } } do for k = 0, 5 do B.box(r[1] + (k % 3 - 1) * 9, 0.2, r[2] - math.floor(k / 3) * 6, 4, 2.4, 2.4, C(214, 160, 100), M.WoodPlanks) end end
	B.sign(15, 4, -48.8, 18, 6, "TIKI-TAKA 101", 0, C(34, 80, 60)) B.sign(51, 4, -48.8, 18, 6, "OFFSIDE RULE 📐", 0, C(34, 80, 60)) B.sign(-14, 5, -48.8, 12, 5, "2 + 2 = GOAL", 0, C(34, 80, 60))
	B.spot("lavelle", 40, 0.2, -45, 45)
	B.sign(13, 4, 8.8, 20, 6, "🟥 🟦 🟨 🟩", 180, C(34, 80, 60), nil, { tag = "CodeBoard" }) B.sign(13, 1.6, 8.8, 14, 2, "secret basement code. shhh!", 180, C(34, 80, 60))
	B.sign(-41, 11, -20, 34, 5, "SOCCER SCHOOL", -90, C(40, 70, 160), C(255, 225, 90))
	-- vents: climb the shelf in the first classroom, then crawl along the roof tunnel
	B.box(-32, 0.2, -46.5, 5, 4.4, 4, C(150, 100, 60), M.Wood) B.box(-36.4, 0.2, -45, 4, 9, 6, C(150, 100, 60), M.Wood) B.ladder(-29, 9, -47, 6, C(190, 194, 204))
	local metal = C(176, 182, 194)
	B.wall("x", 13, 14.2, -48.6, 90, 7.4, 0.6, metal, M.DiamondPlate) B.wall("x", 9, 14.2, -41, 82, 7.4, 0.6, metal, M.DiamondPlate)
	B.wall("z", -31.6, 14.2, -44.8, 8, 7.4, 0.6, metal, M.DiamondPlate) B.wall("z", 58, 14.2, -35, 27, 7.4, 0.6, metal, M.DiamondPlate) B.wall("z", 50, 14.2, -31.4, 19, 7.4, 0.6, metal, M.DiamondPlate) B.wall("x", 54, 14.2, -21.8, 8.6, 7.4, 0.6, metal, M.DiamondPlate)
	B.slab(-32, -49, 58.4, -40.6, 22.2, 0.6, {}, metal, M.DiamondPlate) B.slab(49.6, -40.6, 58.4, -21.4, 22.2, 0.6, {}, metal, M.DiamondPlate)
	for i, x in { -12, 4, 20, 36 } do B.spinner(x, 14.2, -44.8, 6.6, 2.2, i % 2 == 0 and 130 or -150, C(255, 70, 70)) B.ball(x + 8, 20.6, -44.8, 0.8, C(255, 150, 90), M.Neon, { light = C(255, 150, 90), range = 16, ghost = true }) end
	B.spot("kaka", 54, 14.2, -25, 180)
	-- gym with a stage and lockers
	B.room(95, 0, -20, 50, 20, 60, C(120, 150, 200), M.Brick, { w = { { 0, 10, 0, 9 } }, s = { { 10, 9, 0, 9 } } }, { floor = C(214, 164, 104), roofColor = C(90, 110, 150) })
	B.wall("z", 70.5, 0, -20, 12, 10, 1.4, C(120, 150, 200), M.Brick, { { 0, 10, 0, 9 } })
	B.box(95, 4.8, -42, 40, 0.8, 14, C(150, 96, 60), M.WoodPlanks) B.box(95, 0.2, -35.4, 26, 4.6, 0.8, C(150, 96, 60), M.WoodPlanks) B.steps(77.6, 0.2, -30, "n", 4, 5, 1.3, 1.6, C(150, 96, 60), M.WoodPlanks) for _, x in { 76, 114 } do B.box(x, 5.6, -36, 3, 13, 1, C(200, 40, 50), M.Fabric) end
	B.spot("kante", 92, 0.2, -42, 0, { small = true })
	for i = 0, 7 do if i ~= 4 then B.box(74 + i * 4.4, 0.2, 6, 3.8, 8, 3, C(60, 110, 200), M.Metal) end end B.spot("musiala", 91.6, 0.2, 7, 180)
	for _, z in { -28, 0 } do B.box(118, 9, z, 0.5, 5, 7, C(255, 255, 255)) B.disc(116, 10, z, 3, 0.3, C(255, 120, 40), M.Metal, { ghost = true, rot = 0 }) end
	for _, x in { 84, 106 } do B.box(x, 18.6, -14, 10, 0.5, 3, C(255, 252, 240), M.Neon, { light = C(255, 250, 235), range = 44, ghost = true }) end
	-- up to the bell on the roof
	B.ladder(20, 0, -52, 16) B.hops({ { 62, 17.6, -6, 4 } }, brick, M.Brick, { thick = 3 }) B.box(64.4, 14.2, -10, 4, 6, 4, metal, M.Metal)
	B.box(-28, 14.2, -12, 14, 26, 14, brick, M.Brick) B.box(-28, 40.2, -12, 18, 1, 18, C(90, 60, 50), M.Slate)
	for _, x in { -35, -21 } do B.box(x, 41.2, -12, 1.6, 10, 1.6, C(110, 76, 50), M.Wood) end B.box(-28, 51.2, -12, 17, 1.6, 4, C(110, 76, 50), M.Wood) B.cyl(-28, 45, -12, 5, 5, C(230, 180, 60), M.Metal, { ghost = true })
	B.hops({ { 8, 18.4, -8, 4 }, { -2, 22.8, -12, 3.6 }, { -11, 27, -6, 3.4 }, { -15, 31.2, 2, 3 }, { -26, 35.4, 1.4, 3 }, { -36, 38, -2, 3 } }, C(255, 200, 70), M.WoodPlanks)
	B.spot("yamal", -31, 41.2, -8, -90)
	-- basement: colour code door, then lasers
	for i = 0, 17 do B.box(58 - i * 1.35, -20.2, -1, 1.35, 20.2 - i * 1.15, 12, C(150, 152, 160), M.Concrete) end
	B.box(90, -22, 15, 122, 1.8, 50, C(96, 100, 112), M.Concrete)
	B.wall("x", 45, -20.2, 8, 30, 18.6, 1, C(130, 134, 146), M.Concrete, { { -9, 9, 0, 9 } })
	B.wall("z", 62, -20.2, 24, 32, 18.6, 1, C(130, 134, 146), M.Concrete, { { 0, 10, 0, 10 } })
	B.gate(62, -20.2, 24, 1.4, 10, 10, "code", C(190, 120, 255), M.Neon)
	B.sign(61, -9.6, 24, 10, 1.6, "STEP ON THE CODE", -90, C(40, 30, 60))
	for i, c in { C(255, 60, 60), C(60, 120, 255), C(255, 225, 60), C(70, 220, 100) } do B.button(34 + i * 5.4, -20.2, 32, "code", i, c, 3.6) end
	B.ball(46, -5, 24, 1.4, C(200, 180, 255), M.Neon, { light = C(200, 180, 255), range = 34, ghost = true })
	B.kill(106, -20.2, 24, 86, 0.8, 32, C(150, 60, 255), M.Neon, { light = C(150, 60, 255), range = 44 })
	B.box(66, -20.2, 24, 7, 1.6, 12, tile, M.Marble)
	for i = 1, 8 do B.hops({ { 66 + i * 8.8, -18.4 + (i % 3) * 1.4, 24 + ({ -7, -1, 6, 0, -6, -9, -2, 5 })[i], i % 4 == 0 and 5 or 2.6, tag = (i % 4 == 1 or i % 4 == 3) and "Vanish" or nil } }, tile, M.Marble) if i % 4 == 0 then B.spinner(66 + i * 8.8, -18.4 + (i % 3) * 1.4, 24 + ({ -7, -1, 6, 0, -6, -9, -2, 5 })[i], 8, 1.6, 140, C(255, 60, 90)) end end
	B.box(146, -20.2, 24, 8, 3, 14, C(255, 205, 70), M.Metal, { light = C(255, 220, 120), range = 30 }) B.spot("maldini", 146.4, -17.2, 24, -90)
	-- playground
	B.box(-110, 0, 90, 70, 0.2, 50, C(230, 200, 130), M.Sand)
	B.box(-120, 11, 90, 10, 1, 10, C(255, 200, 60)) for _, x in { -124, -116 } do for _, z in { 86, 94 } do B.box(x, 0, z, 1, 11, 1, C(220, 60, 60)) end end
	B.ladder(-126, 0, 90, 14, C(220, 60, 60)) B.beam(V(-115, 12, 90), V(-94, 0.6, 90), 5, 0.6, C(60, 140, 240), M.SmoothPlastic) for _, s in { -1, 1 } do B.beam(V(-115, 13.6, 90 + s * 2.8), V(-94, 2.2, 90 + s * 2.8), 0.5, 2, C(40, 110, 210), M.SmoothPlastic) end
	B.spot("donnarumma", -120, 12, 87, 0)
	for _, x in { -96, -86 } do B.box(x, 0, 106, 1, 12, 1, C(60, 160, 90)) end B.box(-91, 12, 106, 11, 1, 1, C(60, 160, 90)) B.box(-91, 3, 106, 4, 0.5, 2, C(220, 60, 60)) for _, x in { -92.6, -89.4 } do B.box(x, 3.5, 106, 0.2, 8.5, 0.2, C(90, 90, 96), nil, { ghost = true }) end
	-- school pitch
	B.box(-20, 0, 120, 96, 0.2, 60, C(74, 170, 74), M.Grass) for _, x in { -66, 26 } do B.box(x, 0.2, 112, 0.7, 7, 0.7, C(255, 255, 255)) B.box(x, 0.2, 128, 0.7, 7, 0.7, C(255, 255, 255)) B.box(x, 7.2, 120, 0.7, 0.7, 16.7, C(255, 255, 255)) end B.box(-20, 0.2, 120, 0.7, 0.06, 60, C(255, 255, 255), nil, { ghost = true })
	-- radio tower
	local tx, tz, rd = 160, 130, C(226, 70, 60)
	for i = 0, 9 do B.box(tx, i * 13, tz, 5 - i * 0.2, 13, 5 - i * 0.2, i % 2 == 0 and rd or C(245, 245, 245), M.Metal) end
	B.ladder(tx + 3.6, 0, tz, 22) B.box(tx + 3.6, 22, tz - 5, 4, 1, 5, C(120, 124, 136), M.DiamondPlate)
	B.hops({ { tx - 1, 26, tz - 9, 3 }, { tx - 9, 30, tz - 5, 3 }, { tx - 9, 34.2, tz + 5, 2.8, tag = "Vanish" }, { tx, 38.4, tz + 9, 2.8 } }, rd, M.Metal)
	B.ladder(tx, 41, tz + 5, 22) B.box(tx + 4.6, 62.6, tz + 5, 5, 1, 4, C(120, 124, 136), M.DiamondPlate)
	B.hops({ { tx + 10, 67, tz - 2, 2.8 }, { tx + 6, 71.2, tz - 10, 2.8, tag = "Vanish" }, { tx - 4, 75.4, tz - 9, 2.6 }, { tx - 10, 79.6, tz - 1, 2.6, tag = "Vanish" }, { tx - 6, 83.8, tz + 8, 2.6 } }, rd, M.Metal)
	B.ladder(tx, 87, tz + 4.4, 24) B.box(tx + 4.6, 110.6, tz + 4, 5, 1, 4, C(120, 124, 136), M.DiamondPlate)
	B.hops({ { tx + 9, 115, tz - 4, 2.4 }, { tx + 2, 119.2, tz - 10, 2.4, tag = "Vanish" }, { tx - 7, 123.4, tz - 6, 2.4 }, { tx - 7, 127.6, tz + 4, 2.4, tag = "Vanish" } }, rd, M.Metal)
	B.cyl(tx, 130, tz, 9, 1, C(120, 124, 136), M.DiamondPlate) B.cyl(tx + 3, 131, tz, 0.6, 10, rd, M.Metal) B.ball(tx + 3, 141.6, tz, 1.8, C(255, 60, 60), M.Neon, { light = C(255, 60, 60), range = 40 })
	B.spot("best", tx - 2, 131, tz, -90)
	-- rocket to the moon
	local rx, rz = -110, -110
	B.cyl(rx, 0, rz, 40, 1.4, C(150, 154, 164), M.Concrete) B.cyl(rx, 6, rz, 13, 40, C(245, 245, 250), M.SmoothPlastic) B.cyl(rx, 46, rz, 10, 6, rd) B.cyl(rx, 52, rz, 6, 6, rd) B.cyl(rx, 58, rz, 2.4, 5, rd)
	for i = 0, 2 do local a = i * 2.094 + 0.5 B.box(rx + math.cos(a) * 8, 1.4, rz + math.sin(a) * 8, 8, 13, 1.4, rd, nil, { rot = -math.deg(a) }) end B.disc(rx, 34, rz + 6.4, 5, 0.8, C(90, 190, 255), M.Neon, { ghost = true })
	B.portal(rx, 1.4, rz + 15, V(0, 904, 0), "ROCKET TO THE MOON", C(180, 200, 255), 0)
	B.sign(rx + 26, 4, rz + 20, 16, 4, "SCIENCE PROJECT 🚀", 45, C(40, 50, 90), nil, { both = true })
	for _, p in { { -160, -40 }, { -160, 40 }, { -30, 60 }, { 20, 60 }, { 160, -60 }, { 170, 60 }, { -170, 160 }, { 90, 170 }, { -40, -90 }, { 40, -100 }, { 120, -110 }, { -170, -160 } } do B.tree(p[1], p[2], B.rand(16, 26)) end
	B.box(-70, 1, 30, 9, 6, 20, C(255, 200, 40)) B.box(-70, 4, 30, 9.2, 2, 17, C(60, 70, 90), M.Glass, { ghost = true })
	B.star(-20, 1, 120) B.star(-160, 1, 60) B.star(100, 1, -90) B.star(60, 1, 80)
end
