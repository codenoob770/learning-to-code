-- The CO-OP menu, the MAP and the SHOP.
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Players = game:GetService("Players")
local Shared = ReplicatedStorage.Shared
local Config, Roster, Zones, Shop = require(Shared.Config), require(Shared.Roster), require(Shared.Zones), require(Shared.Shop)
local UI, State = require(script.Parent.UI), require(script.Parent.State)
local ToServer = ReplicatedStorage.Remotes.ToServer
local C = Color3.fromRGB
local center = { TextXAlignment = Enum.TextXAlignment.Center }
local Menus = {}

function Menus.party(root)
	local window = UI.window(root, "🤝 CO-OP", UI.green, 720, 470)
	local win = window.win
	UI.text(win, "Team up! When one of you finds a player, EVERYBODY in the party gets it.", 20, 68, 680, 24, UI.yellow, center)
	local function column(title, x)
		UI.text(win, title, x, 102, 330, 26, UI.white, nil, true)
		return UI.new("ScrollingFrame", { Parent = win, Position = UDim2.fromOffset(x, 134), Size = UDim2.fromOffset(332, 262), BackgroundColor3 = UI.ink, BackgroundTransparency = 0.45, BorderSizePixel = 0, ScrollBarThickness = 8, AutomaticCanvasSize = Enum.AutomaticSize.Y, CanvasSize = UDim2.fromOffset(0, 0) }, {
			UI.new("UICorner", { CornerRadius = UDim.new(0, 14) }), UI.new("UIListLayout", { Padding = UDim.new(0, 8), HorizontalAlignment = Enum.HorizontalAlignment.Center, SortOrder = Enum.SortOrder.LayoutOrder }), UI.new("UIPadding", { PaddingTop = UDim.new(0, 8) }),
		})
	end
	local mine, others = column("YOUR PARTY", 20), column("PLAYERS IN THIS GAME", 368)
	local leave = UI.button(win, "LEAVE PARTY", 20, 408, 332, 46, UI.red, function() ToServer:FireServer("Leave") end)
	UI.text(win, "Your party is saved: next time you both play, you are a team again.", 368, 410, 332, 42, UI.dim, { TextWrapped = true, max = 18, TextXAlignment = Enum.TextXAlignment.Center })
	local asked = {}

	local function clear(list) for _, c in list:GetChildren() do if c:IsA("Frame") or c:IsA("TextLabel") then c:Destroy() end end end
	local function row(list, order, name, sub, buttonText, color, fn)
		local r = UI.box(list, 0, 0, 312, 52, UI.panel2, { LayoutOrder = order })
		UI.text(r, name, 12, 6, buttonText and 180 or 290, 22, UI.white, { max = 20 }, true)
		UI.text(r, sub, 12, 29, buttonText and 180 or 290, 17, UI.dim)
		if buttonText then UI.button(r, buttonText, 204, 8, 98, 36, color, fn) end
	end
	local function draw()
		if not window.open then return end
		clear(mine) clear(others)
		local inParty = {}
		row(mine, 0, Players.LocalPlayer.DisplayName .. " (you)", `{State.count} found`)
		for i, m in State.party do
			inParty[m.id] = true
			row(mine, i, m.name, `{m.found} found`, "GO TO", UI.blue, function() ToServer:FireServer("GoTo", m.id) window.set(false) end)
		end
		leave.Visible = #State.party > 0
		if #State.party == 0 then UI.text(mine, "Just you so far. Press INVITE next to your partner's name!", 0, 0, 300, 54, UI.dim, { LayoutOrder = 9, TextWrapped = true, max = 19, TextXAlignment = Enum.TextXAlignment.Center }) end
		local n, invitedBy = 0, {}
		for _, inv in State.invites do invitedBy[inv.id] = true end
		for _, p in Players:GetPlayers() do
			if p ~= Players.LocalPlayer and not inParty[p.UserId] then
				n += 1
				local id = p.UserId
				if invitedBy[id] then row(others, n, p.DisplayName, "wants to team up!", "JOIN", UI.green, function() ToServer:FireServer("Accept", id) end)
				else
					row(others, n, p.DisplayName, asked[id] and "invite sent" or "@" .. p.Name, asked[id] and "AGAIN" or "INVITE", asked[id] and UI.panel or UI.green, function()
						asked[id] = true
						ToServer:FireServer("Invite", id)
						draw()
					end)
				end
			end
		end
		if n == 0 then UI.text(others, #State.party > 0 and "Everybody here is already in your party!" or "Nobody else is here yet. Your partner has to join this game on their own phone, tablet or computer.", 0, 0, 300, 84, UI.dim, { LayoutOrder = 1, TextWrapped = true, max = 19, TextXAlignment = Enum.TextXAlignment.Center }) end
	end
	window.onOpen = draw
	State.onChange(draw)
	Players.PlayerAdded:Connect(draw)
	Players.PlayerRemoving:Connect(function(p) asked[p.UserId] = nil task.defer(draw) end)
	return window
end

function Menus.map(root)
	local window = UI.window(root, "🗺️ MAP", UI.blue, 820, 490)
	local win, tiles = window.win, {}
	UI.text(win, "Visit a place once, then you can fast travel there any time.", 20, 66, 780, 22, UI.yellow, center)
	for i, z in Zones do
		local col, row = (i - 1) % 4, (i - 1) // 4
		local b = UI.new("TextButton", { Text = "", AutoButtonColor = true, BackgroundColor3 = z.color, BorderSizePixel = 0, Position = UDim2.fromOffset(18 + col * 198, 98 + row * 128), Size = UDim2.fromOffset(188, 118), Parent = win }, { UI.new("UICorner", { CornerRadius = UDim.new(0, 16) }), UI.new("UIStroke", { Color = UI.ink, Thickness = 3, ApplyStrokeMode = Enum.ApplyStrokeMode.Border }) })
		local tile = { zone = z, button = b }
		tile.emoji = UI.text(b, z.emoji, 0, 8, 188, 44, UI.white, { TextXAlignment = Enum.TextXAlignment.Center })
		UI.text(b, z.name, 8, 54, 172, 26, UI.white, { TextXAlignment = Enum.TextXAlignment.Center }, true)
		tile.info = UI.text(b, "", 8, 84, 172, 22, UI.white, { TextXAlignment = Enum.TextXAlignment.Center }, true)
		b.Activated:Connect(function()
			if State.visited[z.id] then
				UI.sound(1.6, 0.3)
				ToServer:FireServer("Travel", z.id)
				window.set(false)
			else UI.sound(0.5, 0.3) end
		end)
		tiles[i] = tile
	end
	local function draw()
		if not window.open then return end
		for _, t in tiles do
			local have, all = 0, 0
			for _, e in Roster.list do if e.zone == t.zone.id then all += 1 if State.found[e.id] then have += 1 end end end
			local open = State.visited[t.zone.id]
			t.button.BackgroundColor3 = open and t.zone.color:Lerp(UI.ink, 0.15) or C(66, 72, 108)
			t.emoji.Text = open and t.zone.emoji or "🔒"
			t.info.Text = open and (have == all and "ALL FOUND! ⭐" or `{have} / {all} found`) or "not visited yet"
		end
	end
	window.onOpen = draw
	State.onChange(draw)
	return window
end

function Menus.shop(root)
	local window = UI.window(root, "👟 SHOP", UI.orange, 760, 440)
	local win = window.win
	local coins = UI.text(win, "", 440, 13, 240, 32, UI.white, { TextXAlignment = Enum.TextXAlignment.Right }, true)
	local boots = UI.box(win, 18, 72, 724, 92, UI.panel2, nil, 16)
	UI.text(boots, "👟 Speed Boots", 18, 12, 300, 32, UI.white, nil, true)
	local level = UI.text(boots, "", 18, 50, 440, 26, UI.dim)
	local buy = UI.button(boots, "", 500, 20, 206, 52, UI.green, function() ToServer:FireServer("Boots") end)
	UI.text(win, "✨ Trails (they follow you when you run)", 20, 176, 700, 28, UI.white, nil, true)
	local tiles = {}
	for i, t in Shop.trails do
		local col, row = (i - 1) % 3, (i - 1) // 3
		local box = UI.box(win, 18 + col * 245, 212 + row * 108, 234, 98, UI.panel2, nil, 16)
		local bar = UI.box(box, 12, 10, 210, 14, UI.white, nil, 7)
		UI.new("UIGradient", { Color = ColorSequence.new(t.a, t.b), Parent = bar })
		UI.text(box, t.name, 12, 28, 210, 24, UI.white, center, true)
		tiles[i] = { trail = t, button = UI.button(box, "", 32, 56, 170, 34, UI.green, function() ToServer:FireServer("Trail", t.id) end) }
	end
	local function draw()
		if not window.open then return end
		coins.Text = `💰 {State.coins}`
		local price = Shop.boots[State.boots + 1]
		level.Text = `Level {State.boots} of {#Shop.boots}: sprint speed {Config.SprintSpeed + State.boots * Config.BootsBonus}`
		buy.Label.Text = price and `💰 {price}` or "MAX!"
		buy.BackgroundColor3 = (price and State.coins >= price) and UI.green or UI.panel
		for _, t in tiles do
			local own, on = State.trails[t.trail.id], State.trail == t.trail.id
			t.button.Label.Text = on and "TAKE OFF" or own and "WEAR" or `💰 {t.trail.price}`
			t.button.BackgroundColor3 = on and UI.red or own and UI.blue or State.coins >= t.trail.price and UI.green or UI.panel
		end
	end
	window.onOpen = draw
	State.onChange(draw)
	return window
end
return Menus
