-- Little helpers that make every screen look the same.
local TweenService = game:GetService("TweenService")
local SoundService = game:GetService("SoundService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Avatar = require(ReplicatedStorage.Shared.Avatar)
local player = game:GetService("Players").LocalPlayer
local C = Color3.fromRGB

local UI = {
	font = Font.fromEnum(Enum.Font.FredokaOne),
	ink = C(18, 22, 46), panel = C(34, 41, 84), panel2 = C(50, 60, 116), dim = C(160, 170, 214), white = C(255, 255, 255),
	yellow = C(255, 214, 70), green = C(72, 208, 104), red = C(244, 82, 82), blue = C(72, 150, 255), pink = C(255, 110, 180), orange = C(255, 150, 50),
}

function UI.new(class, props, children)
	local i = Instance.new(class)
	for k, v in props do if k ~= "Parent" then i[k] = v end end
	for _, c in children or {} do c.Parent = i end
	if props.Parent then i.Parent = props.Parent end
	return i
end
local New = UI.new

function UI.tween(object, seconds, goal, style, direction)
	local t = TweenService:Create(object, TweenInfo.new(seconds, style or Enum.EasingStyle.Quad, direction or Enum.EasingDirection.Out), goal)
	t:Play()
	return t
end

-- A screen that is always 1000 x 560 "steps" big, on a phone and on a computer
local roots = {}
local function fit()
	local camera = workspace.CurrentCamera
	local size = camera and camera.ViewportSize or Vector2.new(1000, 560)
	local scale = math.clamp(math.min(size.X / 1000, size.Y / 560), 0.45, 1.6)
	for _, r in roots do
		r.UIScale.Scale = scale
		r.Size = UDim2.fromScale(1 / scale, 1 / scale)
	end
end
function UI.screen(name, order, full)
	local gui = New("ScreenGui", { Name = name, DisplayOrder = order, IgnoreGuiInset = full == true, ResetOnSpawn = false, ZIndexBehavior = Enum.ZIndexBehavior.Sibling })
	local root = New("Frame", { Name = "Root", Parent = gui, BackgroundTransparency = 1, Size = UDim2.fromScale(1, 1) }, { New("UIScale", {}) })
	table.insert(roots, root)
	fit()
	gui.Parent = player:WaitForChild("PlayerGui")
	return root, gui
end
function UI.watchSize()
	workspace.CurrentCamera:GetPropertyChangedSignal("ViewportSize"):Connect(fit)
	fit()
end

local function place(props, x, y, w, h)
	props.Position, props.Size = typeof(x) == "UDim2" and x or UDim2.fromOffset(x, y), typeof(w) == "UDim2" and w or UDim2.fromOffset(w, h)
end
local function mix(props, extra) for k, v in extra or {} do props[k] = v end return props end

function UI.box(parent, x, y, w, h, color, extra, corner, stroke)
	local props = { BackgroundColor3 = color or UI.panel, BorderSizePixel = 0, Parent = parent }
	place(props, x, y, w, h)
	local f = New("Frame", mix(props, extra), { New("UICorner", { CornerRadius = UDim.new(0, corner or 12) }) })
	if stroke then New("UIStroke", { Color = stroke, Thickness = 3, Parent = f }) end
	return f
end
function UI.text(parent, text, x, y, w, h, color, extra, outline)
	local props = { BackgroundTransparency = 1, Text = text, TextColor3 = color or UI.white, FontFace = UI.font, TextScaled = true, Parent = parent, TextXAlignment = Enum.TextXAlignment.Left }
	place(props, x, y, w, h)
	local size = extra and extra.max
	if size then extra.max = nil end
	local t = New("TextLabel", mix(props, extra))
	if size then New("UITextSizeConstraint", { MaxTextSize = size, Parent = t }) end
	if outline then New("UIStroke", { Color = typeof(outline) == "Color3" and outline or UI.ink, Thickness = 2, Parent = t }) end
	return t
end
function UI.button(parent, text, x, y, w, h, color, fn, extra)
	local props = { BackgroundColor3 = color, BorderSizePixel = 0, Text = "", AutoButtonColor = true, Parent = parent }
	place(props, x, y, w, h)
	local label = extra and extra.label
	if extra then extra.label = nil end
	local b = New("TextButton", mix(props, extra), {
		New("UICorner", { CornerRadius = UDim.new(0, 12) }),
		New("UIStroke", { Color = UI.ink, Thickness = 3, ApplyStrokeMode = Enum.ApplyStrokeMode.Border }),
		New("UIGradient", { Rotation = 90, Color = ColorSequence.new(C(255, 255, 255), C(205, 205, 215)) }),
	})
	UI.text(b, text, UDim2.fromScale(0.5, 0.5), 0, UDim2.new(1, -12, label or 0.6, 0), 0, UI.white, { Name = "Label", AnchorPoint = Vector2.new(0.5, 0.5), TextXAlignment = Enum.TextXAlignment.Center }, true)
	b.Activated:Connect(function()
		UI.sound(1.4, 0.25)
		fn(b)
	end)
	return b
end

-- one tiny built-in sound, played higher or lower
function UI.sound(pitch, volume)
	local s = New("Sound", { SoundId = "rbxasset://sounds/electronicpingshort.wav", PlaybackSpeed = pitch, Volume = volume or 0.4 })
	SoundService:PlayLocalSound(s)
	task.delay(2, function() s:Destroy() end)
end
function UI.tune(notes, gap, volume)
	task.spawn(function()
		for _, n in notes do UI.sound(n, volume) task.wait(gap or 0.09) end
	end)
end

-- The picture of a player. opts.bust = head and shirt only, opts.dark = secret shadow
function UI.portrait(parent, entry, props, opts)
	opts = opts or {}
	local model = Avatar.build(entry, { noBall = opts.bust, scale = entry.look.small and 1 / 0.66 or 1 })
	if opts.bust then
		for _, p in model:GetChildren() do if p.Name ~= "Root" and p.CFrame.Position.Y < 2.05 then p:Destroy() end end
	end
	local camera = New("Camera", { FieldOfView = 30 })
	camera.CFrame = opts.bust and CFrame.lookAt(Vector3.new(1.3, 5, 10.2), Vector3.new(0.1, 4.55, 0)) or CFrame.lookAt(Vector3.new(0, 4.6, 14), Vector3.new(0.1, 3.3, 0))
	local view = New("ViewportFrame", mix({ BackgroundTransparency = 1, Ambient = C(186, 186, 200), LightColor = C(255, 250, 240), LightDirection = Vector3.new(-0.5, -1, -0.9), Size = UDim2.fromScale(1, 1), Parent = parent }, props))
	if opts.dark then view.ImageColor3, view.ImageTransparency = C(0, 0, 0), 0.35 end
	model.Parent = view
	camera.Parent = view
	view.CurrentCamera = camera
	return view, model
end

-- The big window that the menus use
function UI.window(root, title, color, w, h)
	local shade = New("TextButton", { Name = title, Text = "", AutoButtonColor = false, BackgroundColor3 = C(8, 10, 24), BackgroundTransparency = 0.45, Size = UDim2.fromScale(1, 1), BorderSizePixel = 0, Visible = false, Parent = root })
	local win = UI.box(shade, UDim2.fromScale(0.5, 0.5), 0, w, h, UI.panel, { AnchorPoint = Vector2.new(0.5, 0.5), Active = true }, 20, UI.ink)
	local grow = New("UIScale", { Parent = win })
	local head = UI.box(win, 0, 0, UDim2.new(1, 0, 0, 58), 0, color, nil, 20)
	UI.box(head, UDim2.new(0, 0, 1, -20), 0, UDim2.new(1, 0, 0, 20), 0, color, nil, 0)
	UI.text(win, title, 20, 10, w - 100, 38, UI.white, nil, true)
	local window = { shade = shade, win = win, open = false }
	UI.button(win, "X", UDim2.new(1, -52, 0, 9), 0, 40, 40, UI.red, function() window.set(false) end)
	function window.set(open)
		if window.open == open then return end
		window.open = open
		shade.Visible = open
		if open then
			grow.Scale = 0.85
			UI.tween(grow, 0.22, { Scale = 1 }, Enum.EasingStyle.Back)
			if window.onOpen then window.onOpen() end
		end
	end
	return window
end
return UI
