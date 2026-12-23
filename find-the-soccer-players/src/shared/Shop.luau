-- Things you can buy with coins.
local C = Color3.fromRGB
return {
	boots = { 150, 400, 900, 1800, 3500 }, -- price of each Speed Boots level
	trails = {
		{ id = "grass", name = "Fresh Grass", price = 100, a = C(90, 220, 90), b = C(30, 120, 40) },
		{ id = "ice", name = "Ice Cold", price = 200, a = C(190, 240, 255), b = C(70, 150, 255) },
		{ id = "candy", name = "Bubble Gum", price = 300, a = C(255, 150, 210), b = C(180, 120, 255) },
		{ id = "fire", name = "On Fire", price = 500, a = C(255, 220, 60), b = C(255, 60, 20) },
		{ id = "galaxy", name = "Galaxy", price = 900, a = C(120, 80, 255), b = C(255, 80, 200) },
		{ id = "gold", name = "Golden Boot", price = 2000, a = C(255, 240, 150), b = C(255, 180, 0) },
	},
}
