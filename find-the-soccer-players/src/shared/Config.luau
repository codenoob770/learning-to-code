-- Easy settings. Change the numbers here to change the game!
return {
	GameName = "Find the Soccer Players",

	-- true  = real names (Messi, Ronaldo...). Good for a private game with family and friends.
	-- false = funny nicknames instead. Switch to this BEFORE you ever make the game public.
	UseRealNames = true,

	MaxPartySize = 6,      -- how many people can team up
	WalkSpeed = 20,        -- normal speed
	SprintSpeed = 32,      -- speed when you sprint
	BootsBonus = 3,        -- extra sprint speed for each level of Speed Boots
	GoalsForVault = 5,     -- goals you need to open the Goal Vault
	GoalCoins = 5,         -- coins for every goal you score
	ZoneBonus = 250,       -- coins for finding everybody in one zone
	GoatGate = 75,         -- players you need before the GOAT Gate at the top of the tower opens
	CoopDoorSeconds = 25,  -- how long the two-player door stays open
}
