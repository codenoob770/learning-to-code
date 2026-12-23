-- Every soccer player you can find.
-- p(id, real name, nickname, rarity 1-12, zone, number, look, hint, fact)
-- look = { shirt, shorts, socks, skin 1-5, hair style, hair colour, extras... }
local LIST, BY_ID = {}, {}
local function p(id, name, nick, rarity, zone, number, look, hint, fact)
	local e = { id = id, name = name, nick = nick, rarity = rarity, zone = zone, number = number, look = look, hint = hint, fact = fact }
	table.insert(LIST, e)
	BY_ID[id] = e
end
local C = Color3.fromRGB
local W, K, NAVY = C(245, 245, 245), C(25, 25, 28), C(20, 30, 80)
local BLACK, DARK, BROWN, BLOND, GINGER, GREY = C(20, 17, 16), C(52, 34, 22), C(98, 62, 34), C(232, 196, 110), C(190, 92, 40), C(150, 150, 150)
-- national team colours (no badges or logos)
local KIT = {
	arg = { C(130, 200, 245), K, W, stripes = W }, por = { C(205, 25, 45), C(10, 110, 60), C(205, 25, 45) }, bra = { C(255, 220, 30), C(25, 70, 190), W, trim = C(20, 140, 70) },
	fra = { C(30, 50, 140), W, C(215, 35, 50) }, ned = { C(255, 120, 20), W, C(255, 120, 20) }, ger = { W, K, W, trim = K }, usa = { W, NAVY, W, trim = C(200, 30, 50) },
	esp = { C(205, 20, 35), NAVY, NAVY, trim = C(255, 200, 40) }, ita = { C(25, 90, 200), W, C(25, 90, 200) }, eng = { W, NAVY, W, trim = C(200, 30, 50) }, nor = { C(210, 30, 45), W, NAVY },
	swe = { C(255, 215, 30), C(20, 80, 170), C(255, 215, 30) }, cro = { W, W, C(30, 80, 190), check = C(215, 30, 45) }, egy = { C(205, 25, 40), W, K }, bel = { C(200, 20, 40), K, C(200, 20, 40), trim = C(255, 210, 40) },
	pol = { W, C(210, 30, 50), W }, nir = { C(20, 140, 70), W, C(20, 140, 70) }, civ = { C(255, 130, 30), W, C(20, 140, 70) }, cmr = { C(15, 130, 70), C(200, 30, 40), C(255, 215, 40) },
	kor = { C(220, 40, 50), K, C(220, 40, 50) }, aus = { C(255, 205, 30), C(15, 110, 60), W }, sen = { W, W, W, trim = C(20, 140, 70) }, uru = { C(115, 190, 240), K, K }, wal = { C(205, 25, 40), W, C(205, 25, 40) },
	mar = { C(185, 25, 40), C(15, 110, 60), C(185, 25, 40) }, can = { C(215, 30, 40), C(215, 30, 40), C(215, 30, 40) }, jpn = { C(25, 45, 150), W, C(25, 45, 150) }, nga = { C(20, 150, 80), W, C(20, 150, 80) },
	geo = { W, W, W, trim = C(215, 30, 40) }, mex = { C(15, 120, 70), W, C(200, 30, 40) },
	gkOrange = { C(255, 140, 30), K, C(255, 140, 30), gloves = true }, gkGreen = { C(60, 200, 90), K, C(60, 200, 90), gloves = true }, gkYellow = { C(240, 240, 60), K, C(240, 240, 60), gloves = true },
	gkPink = { C(255, 110, 170), K, C(255, 110, 170), gloves = true }, gkGrey = { C(120, 130, 145), K, C(120, 130, 145), gloves = true }, gkBlack = { K, K, K, gloves = true, trim = W },
}
local function L(kit, skin, hair, hairColor, extra)
	local k = KIT[kit]
	local l = { shirt = k[1], shorts = k[2], socks = k[3], stripes = k.stripes, trim = k.trim, check = k.check, gloves = k.gloves, skin = skin, hair = hair, hairColor = hairColor }
	for key, v in extra or {} do l[key] = v end
	return l
end

-- ===== VERY EASY =====
p("grealish", "Jack Grealish", "Low-Socks Jack", 1, "stadium", 10, L("eng", 1, "slick", BROWN, { band = W, lowSocks = true }), "Standing near the middle of the big pitch. You start right next to him!", "Famous for playing with his socks rolled down.")
p("pickford", "Jordan Pickford", "Penalty Pete", 1, "stadium", 1, L("gkGreen", 1, "short", BLOND), "Every goal needs a goalkeeper...", "Saved a penalty when England won a World Cup shootout in 2018.")
p("giroud", "Olivier Giroud", "Captain Beard", 1, "stadium", 9, L("fra", 1, "slick", DARK, { beard = true }), "Waiting for his turn on the subs' bench.", "Won the World Cup with France in 2018.")
p("tmuller", "Thomas Müller", "Joking Tom", 1, "stadium", 13, L("ger", 1, "curly", BROWN), "He got hungry. Follow the smell of hot dogs outside the stadium.", "Won the Golden Boot at the 2010 World Cup.")
p("rashford", "Marcus Rashford", "Rocket Rash", 1, "city", 11, L("eng", 4, "short", BLACK), "Waiting for the bus in Goal City.", "Helped hungry kids in England get free school meals.")
p("kimmich", "Joshua Kimmich", "Busy Josh", 1, "city", 6, L("ger", 1, "short", BLOND), "Playing in the street soccer cage.", "Can play in midfield or at right-back.")
p("lozano", "Hirving Lozano", "Chucky Zoom", 1, "beach", 22, L("mex", 2, "short", BLACK), "Relaxing under an umbrella.", "Scored the goal that beat Germany at the 2018 World Cup.")
p("ochoa", "Guillermo Ochoa", "Curly Wall", 1, "beach", 13, L("gkOrange", 2, "bigcurly", DARK, { band = K }), "Guarding a goal in the sand.", "Made incredible saves against Brazil at the 2014 World Cup.")
p("casemiro", "Casemiro", "The Tank", 1, "jungle", 5, L("bra", 3, "short", BLACK), "Right by the jungle sign.", "Won the Champions League five times.")
p("kim", "Kim Min-jae", "The Monster", 1, "desert", 4, L("kor", 2, "short", BLACK), "Taking a break at the desert tents.", "His nickname is \"The Monster\".")
p("havertz", "Kai Havertz", "Chill Kai", 1, "snow", 7, L("ger", 1, "slick", DARK), "Warming up by the campfire outside the ski lodge.", "Scored the winning goal in the 2021 Champions League final.")
p("naeher", "Alyssa Naeher", "Safe Hands", 1, "candy", 1, L("gkPink", 1, "ponytail", BROWN), "Next to the candy cane gate.", "Scored a penalty AND saved penalties in the same shootout in 2024.")
-- ===== EASY =====
p("kelly", "Chloe Kelly", "Knee-Lift Chloe", 2, "stadium", 18, L("eng", 1, "ponytail", BLOND), "She climbed all the way to the top row of the stands.", "Scored the winning goal in the Euro 2022 final.")
p("rice", "Declan Rice", "Free-Kick Rice", 2, "stadium", 4, L("eng", 1, "short", BROWN), "Hiding behind the boards near a goal.", "Scored two free kicks in one game against Real Madrid in 2025.")
p("palmer", "Cole Palmer", "Mr. Cold", 2, "city", 20, L("eng", 2, "short", BLACK), "Brrr... he is behind the counter in the pizza shop.", "Scored in the Euro 2024 final.")
p("bsilva", "Bernardo Silva", "Bubble Gum", 2, "city", 10, L("por", 1, "short", DARK, { beard = true }), "Behind a dumpster in a dark alley. Yuck!", "Won four Premier Leagues in a row.")
p("mitoma", "Kaoru Mitoma", "Millimeter Man", 2, "beach", 9, L("jpn", 2, "short", BLACK), "Who built that giant sandcastle?", "Kept a ball in play by about a millimeter against Spain in 2022.")
p("osimhen", "Victor Osimhen", "Masked Striker", 2, "jungle", 9, L("nga", 5, "short", BLOND, { mask = true }), "Playing hide and seek behind some giant roots.", "Was African Footballer of the Year in 2023.")
p("gavi", "Gavi", "Untied Laces", 2, "desert", 9, L("esp", 1, "short", BROWN), "Getting a drink at the oasis.", "Scored at the 2022 World Cup when he was 18.")
p("wirtz", "Florian Wirtz", "7-Second Flo", 2, "snow", 17, L("ger", 1, "short", BROWN), "Inside a little house made of ice.", "Scored for Germany just seconds after kick-off in 2024.")
p("bfernandes", "Bruno Fernandes", "Skip-Step Bruno", 2, "volcano", 8, L("por", 1, "short", DARK, { beard = true }), "Guarding the volcano gate.", "Famous for his little skip before penalties.")
p("kvara", "Khvicha Kvaratskhelia", "Kvaradona", 2, "candy", 7, L("geo", 1, "messy", DARK, { beard = true, band = K, lowSocks = true }), "Standing inside a giant donut.", "Scored in the 2nd minute when Georgia shocked Portugal at Euro 2024.")
p("lavelle", "Rose Lavelle", "Dribbling Rose", 2, "school", 16, L("usa", 1, "bun", BROWN), "She is teaching today. Check the classrooms.", "Scored in the 2019 World Cup final.")
p("donnarumma", "Gianluigi Donnarumma", "Gigi the Giant", 2, "school", 21, L("gkGrey", 1, "messy", DARK, { beard = true }), "On the slide in the playground.", "Was named the best player of Euro 2020.")
-- ===== MEDIUM =====
p("rodri", "Rodri", "Mr. Calm", 3, "stadium", 16, L("esp", 1, "short", DARK), "Behind the big fountain outside the stadium.", "Won the Ballon d'Or in 2024.")
p("emartinez", "Emiliano Martínez", "Dancing Dibu", 3, "stadium", 23, L("gkGreen", 1, "buzz", BLACK, { beard = true }), "Getting changed in the locker room. Find the tunnel!", "Won the Golden Glove at the 2022 World Cup.")
p("foden", "Phil Foden", "The Sniper", 3, "city", 47, L("eng", 1, "buzz", BLOND), "Upstairs in the apartment building.", "Won the Under-17 World Cup in 2017.")
p("pulisic", "Christian Pulisic", "Captain America", 3, "beach", 10, L("usa", 1, "short", DARK), "Fishing at the very end of the pier.", "The first American man to play in a Champions League final.")
p("wilson", "Sophia Wilson", "Soph the Finisher", 3, "beach", 11, L("usa", 3, "ponytail", DARK), "Up in the loft of the surf shack.", "Scored the winner in the 2024 Olympic semi-final.")
p("valverde", "Federico Valverde", "The Falcon", 3, "jungle", 15, L("uru", 1, "short", BROWN), "Somebody built a treehouse...", "Known for his rocket shots from far away.")
p("davies", "Alphonso Davies", "The Road Runner", 3, "desert", 19, L("can", 5, "dreads", BLACK), "He ran into the cactus field. Ouch!", "Scored Canada's first ever goal at a men's World Cup.")
p("odegaard", "Martin Ødegaard", "Wonder Martin", 3, "snow", 10, L("nor", 1, "slick", BLOND), "One of these snowmen is not a snowman.", "Played for Norway when he was only 15.")
p("pedri", "Pedri", "Little Magician", 3, "snow", 8, L("esp", 1, "short", DARK), "Up in the attic of the ski lodge.", "Was named best young player at Euro 2020.")
p("alvarez", "Julián Álvarez", "The Spider", 3, "volcano", 9, L("arg", 1, "short", DARK), "Behind a pile of burnt rocks.", "Scored twice in the 2022 World Cup semi-final.")
p("james", "Lauren James", "LJ Magic", 3, "candy", 7, L("eng", 4, "bun", BLACK), "Someone moved into the gingerbread house.", "Scored twice against China at the 2023 World Cup.")
p("musiala", "Jamal Musiala", "Bambi", 3, "school", 42, L("ger", 3, "short", BLACK), "Hiding between the lockers in the gym.", "Scored three goals at Euro 2024.")
-- ===== TRICKY =====
p("alisson", "Alisson", "Header Keeper", 4, "stadium", 1, L("gkYellow", 1, "slick", DARK, { beard = true }), "On top of the stadium roof. Look for a ladder outside.", "A goalkeeper who scored a last-minute header in 2021!")
p("saka", "Bukayo Saka", "Star Boy", 4, "city", 7, L("eng", 5, "short", BLACK), "On a rooftop. Take the fire escape in the alley.", "Came up through Arsenal's academy.")
p("pogba", "Paul Pogba", "Dab King", 4, "city", 6, L("fra", 5, "mohawk", BLOND), "He wanted to be on a billboard. So he stood on one.", "Scored in the 2018 World Cup final.")
p("suarez", "Luis Suárez", "Snack Attack", 4, "beach", 9, L("uru", 2, "short", BLACK), "Looking for coconuts way up high.", "Uruguay's all-time top scorer.")
p("hegerberg", "Ada Hegerberg", "Golden Ada", 4, "jungle", 14, L("nor", 1, "ponytail", BLOND), "What is behind the waterfall?", "Won the first women's Ballon d'Or in 2018.")
p("hakimi", "Achraf Hakimi", "Panenka Penguin", 4, "desert", 2, L("mar", 3, "curly", BLACK), "Inside the great pyramid, down the long hallway.", "Won a World Cup shootout with a cheeky chip in 2022.")
p("bale", "Gareth Bale", "Golf Gareth", 4, "desert", 11, L("wal", 1, "bun", BROWN), "On a ledge in the red canyon.", "Scored an overhead kick in the 2018 Champions League final.")
p("kroos", "Toni Kroos", "Pass Master", 4, "snow", 8, L("ger", 1, "short", BLOND), "Under the ice of the frozen pitch. There is a hole somewhere...", "Won the Champions League six times.")
p("bronze", "Lucy Bronze", "Never-Stop Lucy", 4, "snow", 2, L("eng", 1, "bun", DARK), "Half way up the snowy mountain.", "Won Euro 2022 and Euro 2025 with England.")
p("rodman", "Trinity Rodman", "Triple Spin", 4, "candy", 5, L("usa", 3, "braids", C(255, 120, 190)), "On the tallest lollipop. Bounce!", "Won Olympic gold in 2024.")
p("kante", "N'Golo Kanté", "Everywhere Man", 4, "school", 13, L("fra", 5, "bald", BLACK, { small = true }), "He is so small he fits under the stage in the gym.", "Won the league two years in a row with two different clubs.")
-- ===== HARD =====
p("rooney", "Wayne Rooney", "Bicycle Wayne", 5, "city", 10, L("eng", 1, "buzz", DARK), "At the very end of the tall yellow crane.", "Scored a famous bicycle kick in the 2011 Manchester derby.")
p("kerr", "Sam Kerr", "Backflip Sam", 5, "beach", 20, L("aus", 2, "ponytail", DARK), "She can see every ship from up there.", "Celebrates her goals with a backflip.")
p("mane", "Sadio Mané", "Lion Heart", 5, "jungle", 10, L("sen", 5, "short", BLACK), "On the very top of the jungle temple.", "Scored the penalty that won Senegal its first Africa Cup of Nations.")
p("benzema", "Karim Benzema", "Big Benz", 5, "desert", 9, L("fra", 3, "buzz", BLACK, { beard = true }), "On the pointy tip of the great pyramid.", "Won the Ballon d'Or in 2022.")
p("vandijk", "Virgil van Dijk", "The Wall", 5, "snow", 4, L("ned", 4, "bun", BLACK, { beard = true }), "Riding the ski lift. Jump from chair to chair!", "Came second in the 2019 Ballon d'Or.")
p("griezmann", "Antoine Griezmann", "Fortnite Dancer", 5, "volcano", 7, L("fra", 1, "long", BLOND), "Across the stepping stones. The floor is lava!", "Was the top scorer at Euro 2016.")
p("morgan", "Alex Morgan", "Tea Time", 5, "candy", 13, L("usa", 1, "ponytail", BROWN, { band = C(255, 130, 200) }), "She is the decoration on top of the giant cake.", "Won two World Cups with the USA.")
p("yamal", "Lamine Yamal", "Homework Kid", 5, "school", 19, L("esp", 4, "curly", BLOND), "Skipping class on the school roof, next to the bell.", "Scored at Euro 2024 when he was only 16.")
p("casillas", "Iker Casillas", "Saint Iker", 5, "caves", 1, L("gkYellow", 1, "short", DARK), "He is guarding the old mine carts, deep under the city.", "Captained Spain to the 2010 World Cup.")
p("son", "Son Heung-min", "Smiling Sonny", 5, "moon", 7, L("kor", 2, "short", BLACK), "He took a rocket. Look inside the moon base.", "Shared the Premier League Golden Boot in 2022.")
-- ===== VERY HARD =====
p("kane", "Harry Kane", "Hurri-Kane", 6, "stadium", 9, L("eng", 1, "slick", BROWN), "On top of one of the four floodlights. Don't look down!", "The top scorer in the history of the England men's team.")
p("drogba", "Didier Drogba", "The Final Boss", 6, "beach", 11, L("civ", 5, "long", BLACK), "Deep in the belly of the shipwreck.", "Scored the winning penalty in the 2012 Champions League final.")
p("eusebio", "Eusébio", "The Black Panther", 6, "jungle", 13, L("por", 4, "short", BLACK), "In the middle of the temple maze.", "Was the top scorer at the 1966 World Cup with 9 goals.")
p("etoo", "Samuel Eto'o", "Lion King", 6, "jungle", 9, L("cmr", 5, "short", BLACK), "At the top of the tallest tree. The vines are strong enough to climb.", "Won the Champions League three times.")
p("vinicius", "Vinícius Júnior", "Samba Vini", 6, "jungle", 7, L("bra", 5, "short", BLACK), "Inside the mouth of the giant stone head.", "Scored in two Champions League finals.")
p("wambach", "Abby Wambach", "Header Queen", 6, "snow", 20, L("usa", 1, "pixie", BLOND), "In the ice cave behind the mountain.", "Scored 184 goals for the USA.")
p("ramos", "Sergio Ramos", "Minute 93", 6, "volcano", 4, L("esp", 1, "slick", BROWN, { beard = true, band = W }), "On the rim of the volcano.", "Scored a famous 93rd-minute header in the 2014 Champions League final.")
p("rapinoe", "Megan Rapinoe", "Purple Power", 6, "candy", 15, L("usa", 1, "pixie", C(200, 110, 230)), "Under the bridge, in the chocolate river.", "Won the Golden Boot and Golden Ball at the 2019 World Cup.")
p("kaka", "Kaká", "Smooth Ricky", 6, "school", 8, L("bra", 1, "short", DARK), "Something is moving in the air vents.", "Won the Ballon d'Or in 2007.")
p("bellingham", "Jude Bellingham", "Hey Jude", 6, "caves", 10, L("eng", 3, "short", BLACK), "On the broken rails above the dark hole.", "Scored a last-minute overhead kick at Euro 2024.")
-- ===== EXTREME =====
p("beckham", "David Beckham", "Bend-It Becks", 7, "city", 7, L("eng", 1, "mohawk", BLOND), "He bent his way across the rooftops to the clock tower.", "Famous all over the world for his curving free kicks.")
p("rcarlos", "Roberto Carlos", "Banana Kick", 7, "beach", 6, L("bra", 4, "bald", BLACK), "On the lonely island. Hop across the buoys!", "His free kick in 1997 curved like magic.")
p("platini", "Michel Platini", "Le Roi", 7, "desert", 10, L("fra", 1, "curly", DARK), "The quicksand swallowed him. Maybe it leads somewhere...", "Scored 9 goals at Euro 1984.")
p("lewandowski", "Robert Lewandowski", "5-in-9 Lewy", 7, "snow", 9, L("pol", 1, "short", DARK), "Past the spinning ice in the frozen cave.", "Scored 5 goals in 9 minutes as a substitute in 2015.")
p("gmuller", "Gerd Müller", "Der Bomber", 7, "snow", 13, L("ger", 1, "messy", DARK), "On the highest point of the snowy mountain.", "Scored the winning goal in the 1974 World Cup final.")
p("neuer", "Manuel Neuer", "Sweeper-Keeper", 7, "volcano", 1, L("gkGreen", 1, "short", BLOND), "Of course he left his goal. Look behind the lavafall.", "Made the \"sweeper-keeper\" style famous.")
p("bonmati", "Aitana Bonmatí", "Midfield Boss", 7, "candy", 6, L("esp", 1, "ponytail", DARK), "Stuck inside the gumball machine. The only way in is the top.", "Was the best player of the 2023 Women's World Cup.")
p("best", "George Best", "The Fifth Beatle", 7, "school", 7, L("nir", 1, "long", BLACK, { beard = true }), "On top of the tall radio tower behind the school.", "Won the Ballon d'Or in 1968.")
p("debruyne", "Kevin De Bruyne", "Assist Machine", 7, "moon", 7, L("bel", 1, "short", GINGER), "At the bottom of the deepest crater.", "Made 20 assists in one Premier League season.")
-- ===== INSANE =====
p("ibra", "Zlatan Ibrahimović", "The Lion", 8, "city", 10, L("swe", 2, "bun", DARK, { beard = true }), "On the tip of the tallest skyscraper. Where else?", "Scored a 30-yard bicycle kick against England in 2012.")
p("iniesta", "Andrés Iniesta", "Pale Knight", 8, "city", 6, L("esp", 1, "buzz", DARK), "One brick wall in the city is fake. Walk through it.", "Scored the winning goal in the 2010 World Cup final.")
p("salah", "Mohamed Salah", "The Pharaoh", 8, "desert", 11, L("egy", 3, "bigcurly", BLACK, { beard = true }), "In the secret tomb of the pyramid. Watch out for the spinning blades.", "Scored 32 league goals in his first season at Liverpool.")
p("modric", "Luka Modrić", "Outside-Boot Luka", 8, "desert", 10, L("cro", 1, "long", BLOND, { band = W }), "On top of the giant stone arch.", "Won the Ballon d'Or in 2018.")
p("buffon", "Gianluigi Buffon", "Superman", 8, "volcano", 1, L("gkGrey", 1, "slick", DARK), "At the end of the volcano forge. Don't touch the spinning hammers!", "Won the World Cup with Italy in 2006.")
p("putellas", "Alexia Putellas", "La Reina", 8, "candy", 11, L("esp", 1, "ponytail", BROWN), "Lost in the jelly maze.", "Won the Ballon d'Or in 2021 and 2022.")
p("maldini", "Paolo Maldini", "The Gentleman", 8, "school", 3, L("ita", 1, "long", DARK), "In the school basement. The blackboard knows the secret color code.", "Played his whole club career for AC Milan.")
p("xavi", "Xavi", "Tiki-Taka", 8, "caves", 8, L("esp", 1, "short", BLACK), "In the heart of the crystal maze.", "Won the World Cup and two Euros with Spain.")
-- ===== LEGENDARY =====
p("yashin", "Lev Yashin", "The Black Spider", 9, "stadium", 1, L("gkBlack", 1, "short", DARK, { cap = K }), "Behind the giant scoreboard. A cable from a floodlight is the only way there.", "The first goalkeeper to win the Ballon d'Or.")
p("haaland", "Erling Haaland", "The Robot", 9, "stadium", 9, L("nor", 1, "bun", BLOND), "He only opens the Goal Vault for real goalscorers. Score some goals!", "Scored 36 goals in his first Premier League season.")
p("beckenbauer", "Franz Beckenbauer", "The Emperor", 9, "snow", 5, L("ger", 1, "curly", DARK), "At the end of the deep ice crack, past the disappearing ice.", "Won the World Cup as a player and as a coach.")
p("mhamm", "Mia Hamm", "Queen Mia", 9, "snow", 9, L("usa", 1, "ponytail", BROWN), "Above the highest peak, where ice floats in the air.", "Won two World Cups and two Olympic gold medals.")
p("henry", "Thierry Henry", "Va-Va-Voom", 9, "candy", 14, L("fra", 4, "bald", BLACK), "On a cotton candy cloud. Bounce higher than ever before!", "Arsenal's all-time top scorer.")
p("neymar", "Neymar", "Rainbow Flick", 9, "caves", 10, L("bra", 3, "mohawk", BLOND), "Across the glowing underground lake, on the last crystal.", "Scored the penalty that won Brazil Olympic gold in 2016.")
-- ===== MYTHIC =====
p("ronaldinho", "Ronaldinho", "Joga Bonito", 10, "beach", 10, L("bra", 4, "longcurly", BLACK, { band = W }), "In a hidden cave under the lonely island. The door is under the water.", "Won the Ballon d'Or in 2005.")
p("cruyff", "Johan Cruyff", "The Turn", 10, "jungle", 14, L("ned", 1, "long", BROWN), "Behind a sealed temple door. Three glowing buttons are hidden in the jungle.", "Made the \"Cruyff turn\" famous at the 1974 World Cup.")
p("zidane", "Zinedine Zidane", "Zizou", 10, "desert", 10, L("fra", 1, "bald", BLACK), "Across the bottomless pit under the desert. Trust the path you cannot see.", "Scored two headers in the 1998 World Cup final.")
p("r9", "Ronaldo Nazário", "O Fenômeno", 10, "volcano", 9, L("bra", 4, "triangle", BLACK), "Over the lava lake, where the floor keeps disappearing.", "Scored both goals in the 2002 World Cup final.")
p("mbappe", "Kylian Mbappé", "Ninja Turtle", 10, "moon", 10, L("fra", 4, "buzz", BLACK), "Beyond the moon rocks that vanish. Only the fastest make it.", "Scored a hat-trick in the 2022 World Cup final.")
-- ===== GODLY =====
p("pele", "Pelé", "The King", 11, "jungle", 10, L("bra", 5, "short", BLACK, { crown = true }), "In a golden nest, high above the whole jungle.", "The only man to win three World Cups as a player.")
p("maradona", "Diego Maradona", "Hand of God", 11, "caves", 10, L("arg", 2, "bigcurly", BLACK, { crown = true }), "One hand is not enough. TWO players must press the two hands at the same time!", "Scored the \"Goal of the Century\" at the 1986 World Cup.")
p("marta", "Marta", "Queen Marta", 11, "moon", 10, L("bra", 3, "ponytail", DARK, { crown = true }), "On the farthest asteroid in space.", "Scored 17 goals at the Women's World Cup.")
-- ===== IMPOSSIBLE =====
p("cr7", "Cristiano Ronaldo", "SIUUU", 12, "volcano", 7, L("por", 2, "slick", BLACK, { crown = true }), "In the burning core of the volcano, at the end of the hardest path in the game.", "The top scorer in the history of men's national teams.")
p("messi", "Lionel Messi", "The GOAT", 12, "tower", 10, L("arg", 1, "short", BROWN, { beard = true, crown = true }), "At the top of the GOAT Tower, behind a gate that only opens for true legends.", "Captained Argentina to win the 2022 World Cup.")

return { list = LIST, byId = BY_ID }
