-- Alien eggs and the pets that hatch from them. Shared by server and HUD.
local Pets = {}

Pets.order = { "moss", "ember", "frost", "void", "crystal", "star" }

-- nights = nights to survive before the egg hatches; weight = spawn chance
Pets.info = {
	moss = {
		name = "Mossling",
		egg = "Moss Egg",
		rarity = "Common",
		color = Color3.fromRGB(111, 168, 78),
		nights = 1,
		weight = 40,
		perk = "Hunger drains 25% slower",
	},
	ember = {
		name = "Emberpup",
		egg = "Ember Egg",
		rarity = "Common",
		color = Color3.fromRGB(226, 85, 43),
		nights = 1,
		weight = 40,
		perk = "+25% attack damage",
	},
	frost = {
		name = "Frostbit",
		egg = "Frost Egg",
		rarity = "Rare",
		color = Color3.fromRGB(143, 208, 242),
		nights = 2,
		weight = 22,
		perk = "Oxygen drains 25% slower",
	},
	void = {
		name = "Voidling",
		egg = "Void Egg",
		rarity = "Rare",
		color = Color3.fromRGB(120, 70, 200),
		nights = 2,
		weight = 22,
		perk = "+20% move speed",
	},
	crystal = {
		name = "Crystalback",
		egg = "Crystal Egg",
		rarity = "Epic",
		color = Color3.fromRGB(232, 139, 190),
		nights = 3,
		weight = 9,
		perk = "+30 max health",
	},
	star = {
		name = "Starwisp",
		egg = "Star Egg",
		rarity = "Legendary",
		color = Color3.fromRGB(244, 197, 66),
		nights = 4,
		weight = 3,
		perk = "+50% scrap from crates",
	},
}

Pets.rarityColor = {
	Common = Color3.fromRGB(190, 200, 210),
	Rare = Color3.fromRGB(90, 170, 255),
	Epic = Color3.fromRGB(210, 110, 255),
	Legendary = Color3.fromRGB(255, 200, 60),
}

return Pets
