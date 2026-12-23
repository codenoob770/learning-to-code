-- THE STICKER BOOK: every player in the game, what you have, what you are missing, hints and facts.
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local Shared = ReplicatedStorage.Shared
local Config, Roster, Rarities, Zones = require(Shared.Config), require(Shared.Roster), require(Shared.Rarities), require(Shared.Zones)
local UI, State = require(script.Parent.UI), require(script.Parent.State)
local ToServer = ReplicatedStorage.Remotes.ToServer
local C = Color3.fromRGB
local Book = {}
local CARD_W, CARD_H, COLUMNS = 108, 134, 5
local zoneById = {}
for _, z in Zones do zoneById[z.id] = z end
local function nameOf(e) return Config.UseRealNames and e.name or e.nick end

function Book.create(root)
	local window = UI.window(root, "📖 STICKER BOOK", C(232, 72, 92), 960, 520)
	local win = window.win
	local counter = UI.text(win, "0 / 100", 372, 14, 124, 30, UI.white, { TextXAlignment = Enum.TextXAlignment.Center }, true)
	local track = UI.box(win, 508, 18, 380, 22, C(150, 36, 60), nil, 11)
	local fill = UI.box(track, 0, 0, UDim2.fromScale(0, 1), 0, UI.yellow, nil, 11)

	local mode, missingOnly, picked = "rarity", false, Roster.list[1]
	local list = UI.new("ScrollingFrame", { Parent = win, Position = UDim2.fromOffset(14, 158), Size = UDim2.fromOffset(596, 350), BackgroundColor3 = UI.ink, BackgroundTransparency = 0.45, BorderSizePixel = 0, ScrollBarThickness = 10, ScrollBarImageColor3 = UI.yellow, ScrollingDirection = Enum.ScrollingDirection.Y, CanvasSize = UDim2.fromOffset(0, 0) }, { UI.new("UICorner", { CornerRadius = UDim.new(0, 14) }) })
	local chips = UI.box(win, 14, 112, 596, 40, UI.panel, { BackgroundTransparency = 1 })
	local cards, groupY = {}, {}
	local refresh, showDetail

	---------------------------------------------------------------- the cards
	local function portraitFor(card, found)
		if card.view and card.viewFound ~= found then card.view:Destroy() card.view = nil end
		if not card.view then
			card.view = UI.portrait(card.pic, card.entry, { Size = UDim2.fromScale(1, 1) }, { bust = true, dark = not found })
			card.viewFound = found
			return true
		end
		return false
	end
	for _, e in Roster.list do
		local color = Rarities[e.rarity].color
		local b = UI.new("TextButton", { Name = e.id, Text = "", AutoButtonColor = true, BackgroundColor3 = color, BorderSizePixel = 0, Size = UDim2.fromOffset(CARD_W, CARD_H), Parent = list, Visible = false }, { UI.new("UICorner", { CornerRadius = UDim.new(0, 12) }) })
		if e.rarity >= 9 then -- shiny foil for the best stickers
			UI.new("UIGradient", { Rotation = 35, Parent = b, Color = ColorSequence.new({ ColorSequenceKeypoint.new(0, C(255, 255, 255)), ColorSequenceKeypoint.new(0.4, C(190, 190, 210)), ColorSequenceKeypoint.new(0.5, C(255, 255, 255)), ColorSequenceKeypoint.new(0.6, C(190, 190, 210)), ColorSequenceKeypoint.new(1, C(255, 255, 255)) }) })
		end
		local pic = UI.box(b, 5, 5, CARD_W - 10, 94, UI.panel2, { ClipsDescendants = true }, 9)
		local card = { entry = e, button = b, pic = pic }
		card.name = UI.text(b, nameOf(e), 5, 102, CARD_W - 10, 27, UI.white, { max = 17, TextXAlignment = Enum.TextXAlignment.Center }, true)
		card.number = UI.text(pic, tostring(e.number), 5, 3, 30, 20, UI.white, { ZIndex = 3 }, true)
		b.Activated:Connect(function()
			UI.sound(1.2, 0.2)
			picked = e
			showDetail()
		end)
		cards[e.id] = card
	end

	local headers, chipButtons = {}, {}
	for i = 1, 12 do
		headers[i] = { bar = UI.box(list, 8, 0, 568, 30, UI.panel2, nil, 8) }
		headers[i].text = UI.text(headers[i].bar, "", 12, 4, 400, 22, UI.white, nil, true)
		headers[i].count = UI.text(headers[i].bar, "", 456, 4, 100, 22, UI.white, { TextXAlignment = Enum.TextXAlignment.Right }, true)
		chipButtons[i] = UI.button(chips, "", (i - 1) * 50, 2, 46, 34, UI.panel2, function()
			UI.tween(list, 0.3, { CanvasPosition = Vector2.new(0, math.max((groupY[i] or 0) - 4, 0)) })
		end, { label = 0.62 })
	end

	local function layout()
		local y = 8
		for i = 1, 12 do
			local group, have, all = {}, 0, 0
			for _, e in Roster.list do
				if (mode == "rarity" and e.rarity == i) or (mode == "zone" and e.zone == Zones[i].id) then
					all += 1
					if State.found[e.id] then have += 1 end
					if not (missingOnly and State.found[e.id]) then table.insert(group, e) end
				end
			end
			if mode == "zone" then table.sort(group, function(a, b) return a.rarity < b.rarity end) end
			local color = mode == "rarity" and Rarities[i].color or Zones[i].color
			groupY[i] = y
			headers[i].bar.Visible = #group > 0
			headers[i].bar.Position = UDim2.fromOffset(8, y)
			headers[i].bar.BackgroundColor3 = color:Lerp(UI.ink, 0.35)
			headers[i].text.Text = mode == "rarity" and Rarities[i].name or `{Zones[i].emoji} {Zones[i].name}`
			headers[i].count.Text = have == all and "DONE! ⭐" or `{have} / {all}`
			chipButtons[i].Label.Text = mode == "rarity" and `{have}/{all}` or Zones[i].emoji
			chipButtons[i].BackgroundColor3 = have == all and UI.green or color:Lerp(UI.ink, 0.25)
			if #group > 0 then y += 36 end
			for n, e in group do
				local col, row = (n - 1) % COLUMNS, (n - 1) // COLUMNS
				cards[e.id].y = y + row * (CARD_H + 6)
				cards[e.id].button.Position = UDim2.fromOffset(8 + col * (CARD_W + 7), cards[e.id].y)
			end
			for _, e in group do cards[e.id].shown = true end
			if #group > 0 then y += math.ceil(#group / COLUMNS) * (CARD_H + 6) + 8 end
		end
		list.CanvasSize = UDim2.fromOffset(0, y)
	end

	function refresh()
		if not window.open then return end
		for _, card in cards do
			card.shown = false
			local found = State.found[card.entry.id] == true
			card.button.BackgroundColor3 = found and Rarities[card.entry.rarity].color or C(70, 78, 120)
			card.name.TextColor3 = found and UI.white or UI.dim
			card.pic.BackgroundColor3 = found and Rarities[card.entry.rarity].color:Lerp(C(255, 255, 255), 0.45) or Rarities[card.entry.rarity].color:Lerp(UI.ink, 0.6)
			card.number.Visible = found
		end
		layout()
		for _, card in cards do card.button.Visible = card.shown end
		counter.Text = `{State.count} / {#Roster.list}`
		UI.tween(fill, 0.4, { Size = UDim2.fromScale(math.max(State.count / #Roster.list, 0.001), 1) })
		showDetail()
	end

	-- only build the pictures you can see, a few at a time, so phones stay fast
	RunService.Heartbeat:Connect(function()
		if not window.open then return end
		local top, budget = list.CanvasPosition.Y, 3
		for _, card in cards do
			if card.shown and budget > 0 then
				local near = card.y > top - 160 and card.y < top + 370
				if near then
					if portraitFor(card, State.found[card.entry.id] == true) then budget -= 1 end
				elseif card.view and (card.y < top - 900 or card.y > top + 1200) then
					card.view:Destroy()
					card.view = nil
				end
			end
		end
	end)

	---------------------------------------------------------------- buttons above the list
	local function tab(text, x, w, color, fn) return UI.button(win, text, x, 68, w, 36, color, fn) end
	local byRarity, byZone, missing
	local function paint()
		byRarity.BackgroundColor3 = mode == "rarity" and UI.blue or UI.panel2
		byZone.BackgroundColor3 = mode == "zone" and UI.blue or UI.panel2
		missing.BackgroundColor3 = missingOnly and UI.orange or UI.panel2
		list.CanvasPosition = Vector2.new(0, 0)
		refresh()
	end
	byRarity = tab("BY RARITY", 14, 180, UI.blue, function() mode = "rarity" paint() end)
	byZone = tab("BY PLACE", 202, 180, UI.panel2, function() mode = "zone" paint() end)
	missing = tab("ONLY MISSING", 390, 220, UI.panel2, function() missingOnly = not missingOnly paint() end)

	---------------------------------------------------------------- the page on the right
	local page = UI.box(win, 622, 68, 324, 440, UI.ink, { BackgroundTransparency = 0.35 }, 16)
	local frame = UI.box(page, 10, 10, 304, 184, UI.panel2, { ClipsDescendants = true }, 12)
	local title = UI.text(page, "", 12, 198, 300, 34, UI.white, { TextXAlignment = Enum.TextXAlignment.Center }, true)
	local badge = UI.box(page, 12, 236, 142, 28, UI.panel2, nil, 14)
	local badgeText = UI.text(badge, "", 8, 4, 126, 20, UI.white, { TextXAlignment = Enum.TextXAlignment.Center }, true)
	local where = UI.text(page, "", 162, 240, 152, 20, UI.dim, { TextXAlignment = Enum.TextXAlignment.Center })
	local info = UI.text(page, "", 14, 270, 296, 108, UI.white, { max = 19, TextWrapped = true, TextXAlignment = Enum.TextXAlignment.Center })
	local spin, detailModel, detailKey = 0, nil, nil
	local detailView
	local action = UI.button(page, "", 40, 386, 244, 44, UI.green, function()
		if State.found[picked.id] then ToServer:FireServer("Buddy", picked.id)
		elseif not State.hints[picked.id] then ToServer:FireServer("Hint", picked.id) end
	end)
	function showDetail()
		local e = picked
		local rarity, found = Rarities[e.rarity], State.found[e.id] == true
		local key = e.id .. tostring(found)
		if key ~= detailKey then
			detailKey = key
			if detailView then detailView:Destroy() end
			detailView, detailModel = UI.portrait(frame, e, { Size = UDim2.fromScale(1, 1) }, { dark = not found })
			spin = 0
		end
		frame.BackgroundColor3 = found and rarity.color:Lerp(C(255, 255, 255), 0.35) or rarity.color:Lerp(UI.ink, 0.6)
		title.Text = nameOf(e)
		badge.BackgroundColor3, badgeText.Text = rarity.color:Lerp(UI.ink, 0.2), rarity.name
		where.Text = `{zoneById[e.zone].emoji} {zoneById[e.zone].name}`
		if found then
			info.Text, info.TextColor3 = e.fact, UI.white
			action.Visible, action.BackgroundColor3 = true, State.buddy == e.id and UI.red or UI.green
			action.Label.Text = State.buddy == e.id and "STOP FOLLOWING ME" or "MAKE MY BUDDY"
		elseif State.hints[e.id] then
			info.Text, info.TextColor3 = "💡 " .. e.hint, UI.yellow
			action.Visible = false
		else
			info.Text, info.TextColor3 = "Not found yet! Keep looking...", UI.dim
			action.Visible, action.BackgroundColor3 = true, UI.orange
			action.Label.Text = rarity.hintCost == 0 and "💡 FREE HINT" or `💡 HINT: {rarity.hintCost} coins`
		end
	end
	RunService.Heartbeat:Connect(function(dt)
		if window.open and detailModel then
			spin += dt * 0.9
			detailModel:PivotTo(CFrame.Angles(0, math.sin(spin) * 0.9, 0))
		end
	end)

	window.onOpen = refresh
	State.onChange(function() refresh() end)
	function Book.show(id)
		picked = Roster.byId[id] or picked
		window.set(true)
		showDetail()
	end
	return window
end
return Book
