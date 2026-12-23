-- From super easy to basically impossible. hintCost = coins for a hint (0 = free).
local C = Color3.fromRGB
return {
	{ name = "Very Easy",  color = C(168, 240, 150), coins = 10,   hintCost = 0 },
	{ name = "Easy",       color = C(78, 214, 95),   coins = 20,   hintCost = 0 },
	{ name = "Medium",     color = C(255, 221, 64),  coins = 35,   hintCost = 0 },
	{ name = "Tricky",     color = C(255, 170, 46),  coins = 55,   hintCost = 15 },
	{ name = "Hard",       color = C(255, 110, 54),  coins = 80,   hintCost = 25 },
	{ name = "Very Hard",  color = C(240, 58, 58),   coins = 120,  hintCost = 40 },
	{ name = "Extreme",    color = C(255, 84, 170),  coins = 180,  hintCost = 60 },
	{ name = "Insane",     color = C(170, 84, 255),  coins = 260,  hintCost = 90 },
	{ name = "Legendary",  color = C(255, 190, 0),   coins = 400,  hintCost = 130 },
	{ name = "Mythic",     color = C(40, 220, 255),  coins = 600,  hintCost = 180 },
	{ name = "Godly",      color = C(255, 255, 255), coins = 1000, hintCost = 250 },
	{ name = "IMPOSSIBLE", color = C(255, 0, 60),    coins = 5000, hintCost = 400 },
}
