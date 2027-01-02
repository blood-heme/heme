-- The lake clock and camera are independent of the wave timer.
inputs = { tick=Tick, px=Number(640), py=Number(360), held=Number() }
outputs = { daylight=Number(0.2916666666666667), yaw=Number(), pitch=Number(), opacity=Number(1), paused=Number(), aa=Number(2) }
state = {
    clockTime=Number(175), stopped=Number(), idle=Number(), capture=Number(),
    lastX=Number(640), lastY=Number(360), azimuth=Number(), elevation=Number(), level=Number(2)
}

function tick(delta)
    local dx, dy = px-lastX, py-lastY
    local down = held > 0
    if down or dx ~= 0 or dy ~= 0 then idle = 0 else idle = idle + delta end

    if not down then
        capture = 0
    elseif capture == 0 then
        -- Capture once so dragging through the panel cannot change gestures.
        if py >= 626 and py <= 694 and px >= 18 and px < 302 then
            capture = 3
            level = math.floor((px-18)/71)
        elseif py >= 626 and py <= 694 and px >= 314 and px <= 966 then
            capture = 3
            if px <= 378 then
                stopped = 1-stopped
            elseif px >= 482 then
                capture = 2
            end
        else
            capture = 1
        end
    elseif capture == 1 then
        azimuth = math.max(-12, math.min(12, azimuth+dx*0.05))
        elevation = math.max(-2, math.min(5, elevation+dy*0.035))
    end

    if capture == 2 then
        clockTime = math.max(0, math.min(599.999, (px-500)*600/440))
    elseif stopped == 0 then
        clockTime = (clockTime+delta)%600
    end
    lastX, lastY = px, py
    emit("daylight",clockTime/600)
    emit("yaw",azimuth)
    emit("pitch",elevation)
    emit("opacity",math.max(0,math.min(1,(3.45-idle)/0.45)))
    emit("paused",stopped)
    emit("aa",level)
end
