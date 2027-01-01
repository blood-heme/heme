-- Connect Timer.tick to tick and a Boolean to enabled.
-- Disabling pauses the cycle and leaves the last output untouched.
inputs = { tick = Tick, enabled = Bool(false) }
outputs = { pulse = Number }
state = { phase = Number(0) }

function tick(delta)
    if not enabled then return end

    -- Snap tiny rounding errors at the two transition points.
    local t = (phase + 1e-9) % 6
    emit("pulse", t < 2 and 1 or 0)
    phase = (phase + delta) % 6
end
