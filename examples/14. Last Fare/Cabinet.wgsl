// Pixel coordinates in the cabinet's 400 x 260 frame. The remaining atlas rows
// hold five engraved symbols, the counter digits and the message strip.
fn shade(color: vec4f, uv: vec2f, clock: f32, reels: vec3f, fare: vec4f, result: vec3f) -> vec4f {
    let p = floor(objectUV()*vec2f(400.0,260.0));
    let t = floor(clock*15.0)/15.0;
    let spinning = result.x == 1.0;
    let cleared = result.x == 4.0 || result.x == 5.0;
    let paid = result.x == 3.0 || result.x == 7.0 || cleared;
    var rgb = sampleSlot(0u,(p+0.5)/400.0).rgb;
    // Project the strip onto a barrel. Fractional travel wraps at either end.
    let index = clamp(floor((p.x - 110.0)/60.0),0.0,2.0);
    let x = p.x - 140.0 - 60.0*index;
    let z = (p.y - 125.0)/36.0;
    let locked = (u32(fare.w) & (1u << u32(index))) != 0u;
    if (abs(x)<27.0 && abs(z)<1.0) {
        let offset = reels[u32(index)] + z*(0.63+z*z*0.27);
        let strip = fract(offset+0.5);
        let icon = floor(fract(floor(offset+0.5)/5.0+0.001)*5.0);
        let st = vec2f(30.0+icon*60.0+x,261.0+floor(strip*56.0));
        rgb = sampleSlot(0u,(st+0.5)/400.0).rgb;
        rgb *= (1.0 - 0.84*z*z)*(1.0 - 0.26*pow(abs(x)/27.0,4.0));
        rgb += vec3f(0.23,0.22,0.19)*exp(-abs(z+0.47)*22.0);
        if (strip<0.025) { rgb *= 0.25; }
        if (locked) { rgb *= vec3f(0.64,1.1,1.1); }
        if (abs(z)<0.64 && paid) { rgb += vec3f(0.08,0.05,0.0)*(1.0+sin(clock*9.0)); }
    }
    if (locked && abs(x)<25.0 && abs(p.y - 176.0)<8.0) {
        rgb = mix(vec3f(0.11,0.72,0.61),vec3f(0.02,0.1,0.12),step(0.5,rgb.r));
    }
    // Two digit counters, with the same glyphs reused for the last award.
    var dx = -1.0;
    var value = 0.0;
    var dy = p.y - 62.0;
    if (p.x>=144.0 && p.x<164.0) { dx=p.x - 144.0; value=fare.x; }
    if (p.x>=205.0 && p.x<225.0) { dx=p.x - 205.0; value=fare.y; }
    if (p.x>=269.0 && p.x<289.0) { dx=p.x - 269.0; value=fare.z; }
    if (abs(p.y - 203.0)<8.0 && p.x>=99.0 && p.x<237.0) {
        let msg = floor(result.x);
        let atlas = vec2f(55.0+130.0*(msg%3.0),349.0+18.0*floor(msg/3.0));
        let extra = msg==3.0 || msg==7.0;
        let q = p-vec2f(select(167.0,151.0,extra),203.0);
        if (abs(q.x)<55.0) {
            let glyph = sampleSlot(0u,(atlas+q+0.5)/400.0).rgb;
            rgb = max(rgb,glyph);
        }
        if (extra) { dx=p.x - 187.0; dy=p.y - 195.0; value=result.y; }
    }
    if (dx>=0.0 && dx<20.0 && dy>=0.0 && dy<16.0) {
        let digit = floor(value/select(1.0,10.0,dx<10.0))%10.0;
        let ink = sampleSlot(0u,(vec2f(digit*10.0+dx%10.0,320.0+dy)+0.5)/400.0).rgb;
        rgb = max(rgb,ink);
    }
    let crossing = (fare.y - 22.0)/8.0;
    for (var i=0; i<3; i=i+1) {
        if (f32(i)<=crossing) {
            let dist = length(p-vec2f(346.0+15.0*f32(i),204.0));
            rgb += vec3f(0.2,1.0,0.78)*(1.0-smoothstep(2.0,5.0,dist)+0.33*exp(-dist*0.14));
        }
    }
    // Chasing incandescent lamps, cold harbour reflections and a pulsing lever.
    if (abs(abs(p.x - 200.0) - 109.0)<8.0 && p.y>52.0 && p.y<198.0) {
        let lamp = floor((p.y - 50.0)/14.0);
        let glow = exp(-0.24*length(vec2f(abs(p.x - 200.0) - 109.0,p.y - 57.0-lamp*14.0)));
        rgb += glow*vec3f(1.0,0.56,0.15)*(0.5+sin(lamp*1.8-t*select(5.0,16.0,spinning)));
    }
    if (p.x<75.0 && p.y>130.0 && p.y<201.0 && (p.x<4.0 || p.x>72.0 || p.y>191.0)) {
        rgb += 0.04*sin(p.y*3.0+t*4.0+p.x*0.1);
    }
    // The lever sweeps down to the socket and springs back before the first stop.
    let pull = select(0.0,sin(clamp(result.z*2.1,0.0,1.0)*3.141593),spinning);
    let pivot = vec2f(336.0,163.0);
    let head = round(vec2f(351.0+pull*8.0,94.0+pull*56.0));
    let shaft = head-pivot;
    let along = dot(p-pivot,shaft)/dot(shaft,shaft);
    let side = dot(p-pivot,normalize(vec2f(-shaft.y,shaft.x)));
    if (along>=0.0 && along<=1.0 && abs(side)<6.0) {
        rgb = vec3f(0.12,0.055,0.09);
        if (abs(side)<4.5) { rgb = vec3f(0.58,0.23,0.13); }
        if (abs(side+1.0)<2.0) { rgb = vec3f(1.0,0.74,0.34); }
    }
    let ball = p-head;
    if (length(ball)<18.5) {
        rgb = sampleSlot(0u,(vec2f(334.5,289.5)+ball)/400.0).rgb;
    }
    rgb += vec3f(0.25,0.02,0.0)*exp(-dot(ball,ball)/540.0);
    if (length(ball)<17.0 || (abs(p.x - 278.0)<26.0 && abs(p.y - 204.0)<10.0)) {
        rgb *= select(1.05+0.17*sin(t*5.0),0.75,spinning);
    }
    if (cleared || result.x==7.0) {
        let cell = floor(p.x/24.0);
        let seed = fract(sin(cell*11.0)*843.4);
        let flake = vec2f(p.x%24.0 - 12.0+sin(t*4.0+seed)*6.0,fract((p.y+seed*128.0-t*70.0)/128.0)*128.0 - 64.0);
        let q = abs(flake);
        if (q.x+q.y<4.0 && min(q.x,q.y)<1.0) { rgb += vec3f(1.0,0.85,0.32); }
    }
    let edge = length((p-vec2f(200.0,130.0))/vec2f(245.0,190.0));
    let dither = ((p.x+p.y*3.0)%4.0)/4.0;
    return vec4f(floor(clamp(rgb*(1.0 - 0.26*edge*edge),vec3f(0.0),vec3f(1.0))*31.0+dither)/31.0,1.0);
}

// Use absolute positions to keep the shared corners of the nine quads joined.
fn deform(position: vec2f, uv: vec2f, clock: f32, reels: vec3f, fare: vec4f, result: vec3f) -> vec2f {
    let t = floor(clock*15.0)/15.0;
    let q = (position-vec2f(400.0,260.0))/vec2f(400.0,260.0);
    let kick = select(0.0,1.0,result.x==1.0);
    let drift = vec2f(sin(t*1.2+q.y)*2.8+kick*sin(t*27.0)*3.5,
                      cos(t*1.6+q.x)*2.3+kick*cos(t*33.0)*4.0);
    return round((position+drift*(vec2f(1.0)-abs(q)))*0.5)*2.0;
}
