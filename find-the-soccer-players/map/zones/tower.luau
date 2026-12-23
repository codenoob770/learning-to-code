return function(Kit)
	local B = Kit.zone("tower", -150, 0, -150)
	local C, M, V = B.C, B.M, B.V
	local gold, dark, W = C(255, 205, 60), C(46, 48, 70), C(250, 250, 255)
	B.cyl(0, 0, 0, 56, 1, C(190, 194, 206), M.Marble) B.cyl(0, 1, 0, 22, 400, dark, M.Marble)
	for i = 1, 19 do B.cyl(0, i * 20, 0, 22.8, 1.6, i % 5 == 0 and gold or C(130, 200, 255), M.Neon, { ghost = true, noShadow = true }) end
	B.sign(0, 7, 12.6, 20, 8, "GOAT TOWER 🐐", 0, C(30, 32, 50), gold) B.sign(0, 3, 12.6, 18, 3.4, "Find 75 players to open the gate at the top", 0, C(30, 32, 50))
	local themes = { { C(120, 220, 140), C(90, 190, 255) }, { C(255, 200, 90), C(255, 150, 80) }, { C(255, 120, 170), C(190, 120, 255) }, { C(255, 80, 80), W } }
	local a, y, n = 1.2, 4.6, 0
	while y < 396 do
		n += 1
		local sec = math.min(math.floor(y / 100) + 1, 4)
		local inSec = y % 100
		if inSec > 94 then -- resting floor: a ring with a gap to climb through
			local top = math.ceil(y / 100) * 100
			B.hops({ { math.cos(a) * 16.6, math.max(y, top - 4.6), math.sin(a) * 16.6, 3.4 } }, W, M.SmoothPlastic, { round = true })
			for k = 0, 9 do
				local b = a + 0.1 + (k + 2.4) * 0.392
				B.box(math.cos(b) * 18.4, top - 1, math.sin(b) * 18.4, 15, 1, 8.6, gold, M.Marble, { rot = -math.deg(b), tag = "Checkpoint", name = "RestFloor" })
			end
			y = top + 4.4
			a += 0.1 + 3.4 * 0.392
		end
		if y >= 396 then break end
		local size = ({ 4.4, 3.4, 2.9, 2.4 })[sec]
		local r = ({ 16, 16.6, 17, 17.4 })[sec]
		local vanish = (sec == 2 and n % 4 == 0) or (sec == 3 and n % 2 == 0) or (sec == 4 and n % 3 ~= 0)
		local spin = (sec == 2 and n % 9 == 0) or (sec >= 3 and n % 8 == 5 and not vanish)
		if spin then size += 1.6 end
		B.hops({ { math.cos(a) * r, y, math.sin(a) * r, size, tag = vanish and "Vanish" or nil } }, themes[sec][vanish and 2 or 1], M.SmoothPlastic, { round = true })
		if spin then B.spinner(math.cos(a) * r, y, math.sin(a) * r, 6.4, 1.6, n % 2 == 0 and 110 or -130, C(255, 50, 60)) end
		a += ({ 9.4, 10.4, 11.4, 12 })[sec] / r
		y += ({ 4, 4.2, 4.2, 4.2 })[sec]
	end
	-- the top
	local top = y + 4.4
	B.cyl(0, top - 2, 0, 32, 2, gold, M.Marble)
	B.hops({ { math.cos(a) * 17.4, y, math.sin(a) * 17.4, 2.6 } }, W, M.SmoothPlastic, { round = true })
	local cx, cz = 0, 0
	B.room(cx, top, cz, 22, 16, 22, C(255, 236, 170), M.Marble, { n = { { 0, 9, 0, 11 } }, s = { { 0, 9, 0, 11 } }, e = { { 0, 9, 0, 11 } }, w = { { 0, 9, 0, 11 } } }, { roofColor = gold, eave = 2, roofMat = M.Metal })
	for _, g in { { 0, -10.5, 9, 1.4 }, { 0, 10.5, 9, 1.4 }, { 10.5, 0, 1.4, 9 }, { -10.5, 0, 1.4, 9 } } do B.gate(cx + g[1], top, cz + g[2], g[3], 11, g[4], "goat", C(120, 220, 255), M.Neon) end
	B.cyl(cx, top, cz, 8, 1, gold, M.Neon, { light = gold, range = 40 }) B.ball(cx, top + 26, cz, 9, W, M.SmoothPlastic, { light = gold, range = 60 }) B.cyl(cx, top + 17, cz, 5, 5, gold, M.Metal)
	B.spot("messi", cx, top + 1, cz, 0)
end
