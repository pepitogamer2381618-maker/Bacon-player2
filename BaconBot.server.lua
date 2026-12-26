-- Bacon Player 2
-- Script de servidor para una experiencia PROPIA de Roblox.
-- Requiere ServerStorage.BaconBotRig (un rig humanoide con Humanoid y HumanoidRootPart).
-- No es un script de Delta ni modifica experiencias ajenas.

local Players = game:GetService("Players")
local ServerStorage = game:GetService("ServerStorage")

local TEMPLATE_NAME = "BaconBotRig"
local FOLLOW_DISTANCE = 7
local UPDATE_INTERVAL = 0.7

local template = ServerStorage:WaitForChild(TEMPLATE_NAME)

local function spawnBotForPlayer(player, character)
    local playerRoot = character:WaitForChild("HumanoidRootPart", 10)
    if not playerRoot then return end

    local oldBot = workspace:FindFirstChild("BaconBot_" .. player.UserId)
    if oldBot then oldBot:Destroy() end

    local bot = template:Clone()
    bot.Name = "BaconBot_" .. player.UserId
    bot.Parent = workspace

    local humanoid = bot:FindFirstChildOfClass("Humanoid")
    local botRoot = bot:FindFirstChild("HumanoidRootPart")
    if not humanoid or not botRoot then
        warn("BaconBotRig necesita Humanoid y HumanoidRootPart.")
        bot:Destroy()
        return
    end

    bot:PivotTo(playerRoot.CFrame * CFrame.new(FOLLOW_DISTANCE, 0, 2))

    task.spawn(function()
        while bot.Parent and character.Parent and humanoid.Health > 0 do
            local currentCharacter = player.Character
            local currentRoot = currentCharacter and currentCharacter:FindFirstChild("HumanoidRootPart")
            if not currentRoot then break end

            local offset = currentRoot.Position - botRoot.Position
            if offset.Magnitude > FOLLOW_DISTANCE then
                humanoid:MoveTo(currentRoot.Position - currentRoot.CFrame.LookVector * 3)
            else
                humanoid:MoveTo(botRoot.Position)
            end

            task.wait(UPDATE_INTERVAL)
        end
    end)
end

local function onPlayer(player)
    player.CharacterAdded:Connect(function(character)
        spawnBotForPlayer(player, character)
    end)
    if player.Character then
        task.spawn(spawnBotForPlayer, player, player.Character)
    end
end

Players.PlayerAdded:Connect(onPlayer)
for _, player in ipairs(Players:GetPlayers()) do
    onPlayer(player)
end
