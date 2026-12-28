' Cozy Voxel Worlds TV v1.0.0 — Roku SceneGraph Procedural Diorama Renderer
' All 14 original voxel world palettes, OLED Pixel Orbit, clock, 15s Pro Demo, Parental Gate & ChannelStore

sub init()
    m.orbitRoot = m.top.findNode("orbitRoot")
    m.skyTop = m.top.findNode("skyTop")
    m.skyHorizon = m.top.findNode("skyHorizon")
    m.sunGlow = m.top.findNode("sunGlow")
    m.sunCore = m.top.findNode("sunCore")
    m.islandBase = m.top.findNode("islandBase")
    m.islandMid = m.top.findNode("islandMid")
    m.islandTop = m.top.findNode("islandTop")
    m.waterBand = m.top.findNode("waterBand")
    m.cabinWall = m.top.findNode("cabinWall")
    m.cabinWindow = m.top.findNode("cabinWindow")
    m.cabinGlow = m.top.findNode("cabinGlow")
    m.fireFlame = m.top.findNode("fireFlame")
    m.fireCore = m.top.findNode("fireCore")
    m.particleLayer = m.top.findNode("particleLayer")

    m.clockLabel = m.top.findNode("clockLabel")
    m.worldClockLabel = m.top.findNode("worldClockLabel")
    m.hudGroup = m.top.findNode("hudGroup")
    m.titleLabel = m.top.findNode("titleLabel")
    m.subtitleLabel = m.top.findNode("subtitleLabel")
    m.badgeLabel = m.top.findNode("badgeLabel")

    m.demoBanner = m.top.findNode("demoBanner")
    m.demoLabel = m.top.findNode("demoLabel")

    m.settingsModal = m.top.findNode("settingsModal")
    m.gateQuestion = m.top.findNode("gateQuestion")
    m.gateOptions = m.top.findNode("gateOptions")
    m.modalStatus = m.top.findNode("modalStatus")

    m.billingStore = m.top.findNode("billingStore")
    m.animTimer = m.top.findNode("animTimer")
    m.clockTimer = m.top.findNode("clockTimer")

    m.worlds = buildWorldCatalog()
    m.timeModes = ["morning", "day", "sunset", "night"]
    m.worldIndex = 0
    m.timeIndex = 3
    m.tick = 0
    m.isPro = false
    m.demoSecondsLeft = 0
    m.modalOpen = false
    m.gate = invalid
    m.gateSelectedIdx = 0

    initParticles()
    loadPersistedState()
    applyWorldPalette()
    updateClockDisplay()

    m.billingStore.observeField("purchases", "onPurchasesUpdated")
    m.billingStore.observeField("orderStatus", "onOrderStatusChanged")
    m.animTimer.observeField("fire", "onAnimTick")
    m.clockTimer.observeField("fire", "onClockTick")

    m.animTimer.control = "start"
    m.clockTimer.control = "start"
    m.top.setFocus(true)
end sub

function buildWorldCatalog() as Object
    return [
        { id: "campfire-village", name: "Cozy Campfire Village", free: true, sky: "0x120F24FF", horizon: "0x2E1F36FF", ground: "0x2F6E47FF", dirt: "0x4B3427FF", water: "0x38BDF899", accent: "0xF59E0BFF", particle: "ember" },
        { id: "floating-waterfall", name: "Floating Waterfall Island", free: true, sky: "0x102A43FF", horizon: "0x2B6CB0FF", ground: "0x38A169FF", dirt: "0x5A4336FF", water: "0x7DD3FCBB", accent: "0x38BDF8FF", particle: "mist" },
        { id: "sakura-garden", name: "Sakura Zen Garden", free: true, sky: "0x2A1632FF", horizon: "0x5A2E4DFF", ground: "0x437A55FF", dirt: "0x4F3A30FF", water: "0x93C5FDAA", accent: "0xF472B6FF", particle: "petal" },
        { id: "night-rain-train", name: "Night Voxel Rain Train", free: false, sky: "0x0B1224FF", horizon: "0x1A2945FF", ground: "0x243B35FF", dirt: "0x2D2A32FF", water: "0x60A5FAAA", accent: "0x60A5FAFF", particle: "rain" },
        { id: "coral-reef", name: "Underwater Coral Reef", free: false, sky: "0x072F40FF", horizon: "0x0E5A6FFF", ground: "0x1E6B72FF", dirt: "0x8C6D46FF", water: "0x2DD4BFBB", accent: "0x2DD4BFFF", particle: "bubble" },
        { id: "mountain-cabin", name: "Winter Mountain Cabin", free: false, sky: "0x111C33FF", horizon: "0x2B4268FF", ground: "0xD8E6F2FF", dirt: "0x4D5B6EFF", water: "0x93C5FDAA", accent: "0xFBBF24FF", particle: "snow" },
        { id: "cyber-lofi-room", name: "Cyber-LoFi Rooftop Room", free: false, sky: "0x160C29FF", horizon: "0x371B58FF", ground: "0x2D2647FF", dirt: "0x1F1B33FF", water: "0xC084FC88", accent: "0xC084FCFF", particle: "rain" },
        { id: "space-station", name: "Orbital Botanical Station", free: false, sky: "0x060918FF", horizon: "0x152248FF", ground: "0x337A5BFF", dirt: "0x475569FF", water: "0x818CF8AA", accent: "0x818CF8FF", particle: "star" },
        { id: "lighthouse-cove", name: "Misty Lighthouse Cove", free: false, sky: "0x0F1F30FF", horizon: "0x254159FF", ground: "0x3E5C50FF", dirt: "0x475569FF", water: "0x38BDF8BB", accent: "0x38BDF8FF", particle: "mist" },
        { id: "desert-oasis", name: "Starlit Desert Oasis", free: false, sky: "0x131129FF", horizon: "0x3F2A38FF", ground: "0xC89F62FF", dirt: "0x9B7242FF", water: "0x38BDF8BB", accent: "0xF59E0BFF", particle: "ember" },
        { id: "autumn-windmill", name: "Autumn Windmill Valley", free: false, sky: "0x281820FF", horizon: "0x6E3B2CFF", ground: "0xB46B2BFF", dirt: "0x5A3925FF", water: "0x60A5FAAA", accent: "0xFB923CFF", particle: "petal" },
        { id: "crystal-cavern", name: "Glowing Crystal Cavern", free: false, sky: "0x0A1324FF", horizon: "0x132B45FF", ground: "0x1E3A4CFF", dirt: "0x172536FF", water: "0x67E8F9BB", accent: "0x67E8F9FF", particle: "bubble" },
        { id: "cloud-observatory", name: "Brass Cloud Observatory", free: false, sky: "0x161E38FF", horizon: "0x434F6EFF", ground: "0xB89B5EFF", dirt: "0x4B5563FF", water: "0xE2E8F0AA", accent: "0xEAB308FF", particle: "star" },
        { id: "greenhouse-rain", name: "Botanical Rain Conservatory", free: false, sky: "0x0E1F20FF", horizon: "0x1F443DFF", ground: "0x2F7D4BFF", dirt: "0x4A3A2DFF", water: "0x4ADE80AA", accent: "0x4ADE80FF", particle: "rain" }
    ]
end function

sub initParticles()
    m.particles = []
    for i = 0 to 35
        rect = CreateObject("roSGNode", "Rectangle")
        rect.width = 6
        rect.height = 6
        rect.translation = [Rnd(1920), Rnd(1080)]
        rect.color = "0xFDE68ACC"
        m.particleLayer.appendChild(rect)
        m.particles.push({
            node: rect,
            x: Rnd(1920),
            y: Rnd(1080),
            speed: 1.5 + Rnd(4)
        })
    end for
end sub

sub loadPersistedState()
    reg = CreateObject("roRegistrySection", "cozy_voxel_worlds")
    if reg.Exists("isPro") and reg.Read("isPro") = "true" then
        m.isPro = true
    end if
    if reg.Exists("worldIndex") then
        idx = Val(reg.Read("worldIndex"))
        if idx >= 0 and idx < m.worlds.count() then m.worldIndex = idx
    end if
end sub

sub savePersistedState()
    reg = CreateObject("roRegistrySection", "cozy_voxel_worlds")
    if m.isPro then
        reg.Write("isPro", "true")
    else
        reg.Write("isPro", "false")
    end if
    reg.Write("worldIndex", Str(m.worldIndex).Trim())
    reg.Flush()
end sub

sub onModeChanged()
    m.hudGroup.visible = not m.top.isScreensaver
end sub

sub onInitialWorldChanged()
    target = m.top.initialWorldId
    for i = 0 to m.worlds.count() - 1
        if m.worlds[i].id = target then
            m.worldIndex = i
            applyWorldPalette()
            exit for
        end if
    end for
end sub

sub onOpenSettingsChanged()
    if m.top.openSettingsOnStart then
        openParentalGate()
    end if
end sub

sub onEcpPayload()
    payload = m.top.ecpPayload
    if payload = invalid then return
    if payload.DoesExist("worldId") then
        m.top.initialWorldId = payload.worldId
    end if
    if payload.DoesExist("timeOfDay") then
        for i = 0 to m.timeModes.count() - 1
            if m.timeModes[i] = payload.timeOfDay then
                m.timeIndex = i
                applyWorldPalette()
                exit for
            end if
        end for
    end if
end sub

sub applyWorldPalette()
    w = m.worlds[m.worldIndex]
    m.skyTop.color = w.sky
    m.skyHorizon.color = w.horizon
    m.islandTop.color = w.ground
    m.islandBase.color = w.dirt
    m.waterBand.color = w.water
    m.sunCore.color = w.accent
    m.titleLabel.text = w.name
    m.worldClockLabel.text = w.name

    modeLabel = "FREE"
    if not w.free then
        if m.isPro then
            modeLabel = "PRO UNLOCKED"
        else
            modeLabel = "PRO"
        end if
    end if
    m.badgeLabel.text = modeLabel + " (" + Str(m.worldIndex + 1).Trim() + " / " + Str(m.worlds.count()).Trim() + ")"
    m.subtitleLabel.text = modeLabel + " · Time: " + UCase(m.timeModes[m.timeIndex]) + " · 100% original cozy voxel art style"

    pColor = "0xFDE68ACC"
    pW = 6
    pH = 6
    if w.particle = "rain" then
        pColor = "0x93C5FDAA"
        pW = 3
        pH = 22
    else if w.particle = "snow" then
        pColor = "0xF8FAFCDE"
        pW = 7
        pH = 7
    else if w.particle = "petal" then
        pColor = "0xFBCFE8CC"
        pW = 9
        pH = 5
    else if w.particle = "bubble" then
        pColor = "0x67E8F9AA"
        pW = 8
        pH = 8
    end if

    for each p in m.particles
        p.node.width = pW
        p.node.height = pH
        p.node.color = pColor
    end for
end sub

sub onAnimTick()
    m.tick = m.tick + 1
    w = m.worlds[m.worldIndex]

    ' Gentle campfire flicker
    flick = 42 + ((m.tick * 7) mod 12)
    m.fireFlame.height = flick
    m.fireFlame.translation = [501, 152 - flick]

    ' Subtle OLED Pixel Orbit (±6px figure-8 drift)
    orbitX = Int(Sin(m.tick * 0.015) * 6)
    orbitY = Int(Cos(m.tick * 0.011) * 4)
    m.orbitRoot.translation = [orbitX, orbitY]

    ' Animate particles
    for each p in m.particles
        if w.particle = "ember" or w.particle = "bubble" then
            p.y = p.y - p.speed
            p.x = p.x + Sin((m.tick + p.y) * 0.04) * 1.2
            if p.y < 0 then
                p.y = 1080
                p.x = Rnd(1920)
            end if
        else if w.particle = "rain" then
            p.y = p.y + (p.speed * 4.5)
            p.x = p.x - 1.5
            if p.y > 1080 then
                p.y = -20
                p.x = Rnd(1920)
            end if
        else if w.particle = "snow" or w.particle = "petal" then
            p.y = p.y + p.speed * 0.9
            p.x = p.x + Sin((m.tick + p.y) * 0.025) * 1.6
            if p.y > 1080 then
                p.y = -10
                p.x = Rnd(1920)
            end if
        else
            p.x = p.x + p.speed * 0.3
            if p.x > 1920 then p.x = 0
        end if
        p.node.translation = [Int(p.x), Int(p.y)]
    end for
end sub

sub onClockTick()
    updateClockDisplay()
    if m.demoSecondsLeft > 0 then
        m.demoSecondsLeft = m.demoSecondsLeft - 1
        m.demoBanner.visible = true
        m.demoLabel.text = "Pro Demo · " + Str(m.demoSecondsLeft).Trim() + "s left"
        if m.demoSecondsLeft = 0 then
            m.demoBanner.visible = false
            if not m.isPro and not m.worlds[m.worldIndex].free then
                m.worldIndex = 0
                applyWorldPalette()
            end if
        end if
    end if
end sub

sub updateClockDisplay()
    dt = CreateObject("roDateTime")
    dt.ToLocalTime()
    hh = Str(dt.GetHours()).Trim()
    mm = Str(dt.GetMinutes()).Trim()
    if Len(hh) = 1 then hh = "0" + hh
    if Len(mm) = 1 then mm = "0" + mm
    m.clockLabel.text = hh + ":" + mm
end sub

sub openParentalGate()
    a = 12 + Rnd(28)
    b = 11 + Rnd(22)
    ans = a + b
    opts = [ans, ans + 5, ans - 4, ans + 9]
    m.gate = { question: Str(a).Trim() + " + " + Str(b).Trim() + " = ?", answer: ans, options: opts }
    m.gateSelectedIdx = 0
    m.modalOpen = true
    m.settingsModal.visible = true
    renderGate()
end sub

sub renderGate()
    if m.gate = invalid then return
    m.gateQuestion.text = m.gate.question
    line = ""
    for i = 0 to m.gate.options.count() - 1
        valStr = Str(m.gate.options[i]).Trim()
        if i = m.gateSelectedIdx then
            line = line + "[ " + valStr + " ]   "
        else
            line = line + "  " + valStr + "     "
        end if
    end for
    m.gateOptions.text = line
end sub

sub initiateRokuPurchase()
    m.modalStatus.text = "Opening Roku ChannelStore..."
    order = CreateObject("roSGNode", "ContentNode")
    item = order.createChild("ContentNode")
    item.addFields({ code: "cozy_pro_lifetime", qty: 1 })
    m.billingStore.order = order
    m.billingStore.command = "doOrder"
end sub

sub onOrderStatusChanged()
    status = m.billingStore.orderStatus
    if status <> invalid and status.status = 1 then
        m.isPro = true
        savePersistedState()
        m.modalOpen = false
        m.settingsModal.visible = false
        applyWorldPalette()
    else
        m.modalStatus.text = "Purchase canceled or unavailable"
    end if
end sub

sub onPurchasesUpdated()
    purchases = m.billingStore.purchases
    if purchases <> invalid and purchases.getChildCount() > 0 then
        m.isPro = true
        savePersistedState()
        applyWorldPalette()
    end if
end sub

function onKeyEvent(key as String, press as Boolean) as Boolean
    if not press then return false

    if m.modalOpen then
        if key = "left" then
            m.gateSelectedIdx = (m.gateSelectedIdx + 3) mod 4
            renderGate()
            return true
        else if key = "right" then
            m.gateSelectedIdx = (m.gateSelectedIdx + 1) mod 4
            renderGate()
            return true
        else if key = "OK" then
            if m.gate <> invalid and m.gate.options[m.gateSelectedIdx] = m.gate.answer then
                initiateRokuPurchase()
            else
                m.modalStatus.text = "Incorrect answer — please try again"
            end if
            return true
        else if key = "back" then
            m.modalOpen = false
            m.settingsModal.visible = false
            return true
        end if
        return true
    end if

    if key = "right" then
        m.worldIndex = (m.worldIndex + 1) mod m.worlds.count()
        savePersistedState()
        applyWorldPalette()
        return true
    else if key = "left" then
        m.worldIndex = (m.worldIndex + m.worlds.count() - 1) mod m.worlds.count()
        savePersistedState()
        applyWorldPalette()
        return true
    else if key = "up" then
        m.timeIndex = (m.timeIndex + 1) mod m.timeModes.count()
        applyWorldPalette()
        return true
    else if key = "down" then
        m.timeIndex = (m.timeIndex + m.timeModes.count() - 1) mod m.timeModes.count()
        applyWorldPalette()
        return true
    else if key = "OK" then
        w = m.worlds[m.worldIndex]
        if not w.free and not m.isPro then
            m.demoSecondsLeft = 15
            m.demoBanner.visible = true
            m.demoLabel.text = "Pro Demo · 15s left"
        end if
        return true
    else if key = "options" then
        openParentalGate()
        return true
    end if

    return false
end function
