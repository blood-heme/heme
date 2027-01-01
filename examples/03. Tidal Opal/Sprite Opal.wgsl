// Slot 0 stays empty so color carries the sprite color and alpha.
// Slots 1 and 2 are horizontal color ramps.
fn shade(color: vec4f, uv: vec2f, bands: f32, warp: f32, motion: vec2f) -> vec4f {
    // X follows Timer.Elapsed in seconds. Y controls playback speed.
    let phase = motion.x * motion.y * 1.5707963;
    let angle = uv.x * 6.2831853;
    let y = uv.y * 6.2831853;
    let flow = sin(3.0 * angle + y + phase) + 0.45 * sin(5.0 * angle - 2.0 * y);
    let tide = bands * y + warp * (flow + 0.3 * sin(7.0 * angle + 3.0 * y + flow));
    let depth = 0.5 + 0.5 * cos(tide);
    let ocean = sampleSlot(1u, vec2f(depth, 0.5)).rgb;
    let foil = sampleSlot(2u, vec2f(0.5 + 0.5 * sin(angle + y), 0.5)).rgb;
    let vein = 1.0 - smoothstep(0.02, 0.13, abs(sin(tide + 0.65)));
    let gloss = pow(color.g, 12.0);
    let stone = mix(ocean * (0.3 + 0.7 * color.r), foil * (0.55 + 0.45 * color.r), vein);
    return vec4f(stone + vec3f(0.32 * gloss), color.a);
}
