' Cozy Voxel Worlds TV v1.0.0 — Roku Channel & System Screensaver Entry Point
' 100% original cozy voxel art style · Zero third-party trademarks · Zero ads

sub Main(args as Dynamic)
    RunCozyVoxelApp(false, args)
end sub

sub RunScreenSaver()
    RunCozyVoxelApp(true, invalid)
end sub

sub RunScreenSaverSettings()
    RunCozyVoxelApp(false, { openSettings: true })
end sub

sub RunCozyVoxelApp(isScreensaver as Boolean, launchArgs as Dynamic)
    screen = CreateObject("roSGScreen")
    port = CreateObject("roMessagePort")
    screen.SetMessagePort(port)

    scene = screen.CreateScene("CozyVoxelScene")
    scene.isScreensaver = isScreensaver

    if launchArgs <> invalid and type(launchArgs) = "roAssociativeArray" then
        if launchArgs.DoesExist("worldId") then
            scene.initialWorldId = launchArgs.worldId
        end if
        if launchArgs.DoesExist("openSettings") and launchArgs.openSettings = true then
            scene.openSettingsOnStart = true
        end if
    end if

    screen.Show()

    ' External Control Protocol (ECP) input listener for companion remote control
    ecpInput = CreateObject("roInput")
    ecpInput.SetMessagePort(port)

    while true
        msg = wait(0, port)
        msgType = type(msg)

        if msgType = "roSGScreenEvent" then
            if msg.isScreenClosed() then
                exit while
            end if
        else if msgType = "roInputEvent" then
            if msg.isInput() then
                info = msg.GetInfo()
                if info <> invalid then
                    scene.ecpPayload = info
                end if
            end if
        end if
    end while
end sub
