// Last Fare. Parts are individual Mesh Instances. The shared turntable origin
// is the centre of the reel window. The camera dolly is a separate scene binding.
fn meshVertex(p: vec3f, normal: vec3f, uv: vec2f, part: f32, span: vec3f, anchor: vec3f, tile: vec4f, anim: vec4f, fare: vec4f, result: vec2f, roll: f32) -> vec3f {
    let focus = anim.y;
    let t = floor(anim.x*18.0)/18.0;
    let pull = select(0.0, sin(clamp(anim.z*1.55,0.0,1.0)*3.14159),result.x==1.0);
    var v = p*span/1.4;
    if (part>=3.0 && part<=5.0) {
        // Spin a cylinder about its axle. UVs stay glued to the metal.
        let angle = roll*1.2566370614;
        v = vec3f(p.y*span.x,p.x*cos(angle)-p.z*sin(angle),p.z*cos(angle)+p.x*sin(angle));
        v = vec3f(v.x,v.y*span.y,v.z*span.z);
    }
    if (part==6.0 || part==7.0) {
        let pitch = 0.19+pull*1.12;
        let arm = select((1.0-p.y)*span.y,158.0,part==7.0);
        v = vec3f(p.x*span.x,-arm*cos(pitch)+p.z*span.z*sin(pitch),arm*sin(pitch)+p.z*span.z*cos(pitch));
        if (part==7.0) { v = p*span+vec3f(0.0,-arm*cos(pitch),arm*sin(pitch)); }
    }
    if (part==8.0) { v = p*span; }
    if (part==10.0) { return v; }
    if (part==12.0) { v.z += v.y*0.83; }
    let tilt = mix(0.173,0.046,focus)+sin(t*1.7)*0.006;
    let yaw = mix(0.47,0.055,focus)+sin(t*0.82)*0.022;
    let q = anchor+v;
    let z = q.z*cos(yaw)-q.x*sin(yaw);
    return vec3f(q.x*cos(yaw)+q.z*sin(yaw),q.y*cos(tilt)+z*sin(tilt),z*cos(tilt)-q.y*sin(tilt))-anchor;
}

// Snap after perspective projection. Preserve homogeneous depth and W.
fn projectVertex(clip: vec4f, uv: vec2f, part: f32, span: vec3f, anchor: vec3f, tile: vec4f, anim: vec4f, fare: vec4f, result: vec2f, roll: f32) -> vec4f {
    if (clip.w<=0.0) { return clip; }
    let grid = vec2f(200.0,130.0);
    return vec4f(round(clip.xy*grid/clip.w)*clip.w/grid,clip.zw);
}

fn shade(color: vec4f, uv: vec2f, part: f32, span: vec3f, anchor: vec3f, tile: vec4f, anim: vec4f, fare: vec4f, result: vec2f, roll: f32) -> vec4f {
    let atlasSize = vec2f(512.0,640.0);
    let t = floor(anim.x*18.0)/18.0;
    let spinning = result.x==1.0;
    let paid = result.x==3.0 || result.x==7.0 || result.x==4.0 || result.x==5.0;
    let p = floor(tile.xy+clamp(uv,vec2f(0.0),vec2f(0.99999))*tile.zw);
    var rgb = sampleSlot(1u,(p+0.5)/atlasSize).rgb;
    if (part==10.0) {
        let lamp = length(p-vec2f(367.0,445.0));
        rgb += vec3f(0.61,0.44,0.19)*exp(-lamp*0.065);
        if (p.y>530.0) { rgb += vec3f(0.055,0.09,0.075)*sin(p.y*1.3+t*3.0+p.x*0.064); }
    } else if (part==11.0) {
        let ground = uv*vec2f(10.0,6.0);
        rgb = sampleSlot(1u,(vec2f(400.0,256.0)+fract(ground)*vec2f(111.0,102.0))/atlasSize).rgb;
        let pool = length((uv-vec2f(0.5,0.58))*vec2f(4.1,2.5));
        let xz = abs((uv - 0.5)*vec2f(2000.0,1300.0)+vec2f(0.0,-15.0));
        let shadow = smoothstep(0.8,1.2,max(xz.x/310.0,xz.y/207.0));
        rgb *= (0.4+0.82*exp(-pool*pool))*(0.18+0.82*shadow);
        rgb += vec3f(0.14,0.043,0.01)*exp(-pool*pool*3.0)*shadow;
    } else if (part>=3.0 && part<=5.0) {
        // Five symbols wrap around the barrel. This mapping never scrolls in screen space.
        let strip = (uv.x - 0.5)*5.0+5.5;
        let glyph = floor(strip)%5.0;
        let st = vec2f(glyph*60.0+2.0+uv.y*56.0,261.0+fract(strip)*56.0);
        rgb = sampleSlot(1u,(floor(st)+0.5)/atlasSize).rgb;
        let z = cos((uv.x - 0.5)*6.2831853-roll*1.25663706);
        rgb *= (0.17+0.9*pow(max(z,0.0),3.4))*(1.0 - 0.5*pow(abs(uv.y*2.0 - 1.0),5.0));
        rgb += vec3f(0.23,0.21,0.16)*exp(-abs(z - 0.91)*70.0);
        if (fract(strip)<0.02) { rgb *= 0.17; }
        if ((u32(fare.w) & (1u << u32(part - 3.0)))!=0u) { rgb *= vec3f(0.6,1.1,1.12); }
        if (paid) { rgb += vec3f(0.08,0.045,0.0)*(1.0+sin(t*8.0)); }
    } else if (part==7.0 || part==8.0) {
        let shine = exp(-length(uv-vec2f(0.41,0.34))*25.0);
        if (part==7.0) { rgb = color.rgb*vec3f(1.12,0.083,0.042)+vec3f(0.11,0.005,0.007)+shine*1.8; }
        else { rgb = vec3f(1.0,0.41,0.055)*(1.15+0.7*sin(t*6.0+anchor.y*0.06))+color.rgb*0.5; }
    } else if (part==2.0 || part==6.0) {
        let shine = 0.55+0.45*sin(uv.x*12.0+uv.y*2.0+anim.y*3.0);
        rgb = vec3f(0.96,0.57,0.22)*(0.13+0.7*color.rgb)*(0.5+0.85*shine);
        rgb += vec3f(0.7,0.49,0.23)*pow(shine,10.0);
    } else if (part==1.0) {
        rgb *= vec3f(0.42,0.32,0.44)+color.rgb*0.62;
    } else if (part==9.0) {
        rgb = vec3f(0.035,0.028,0.055);
    } else {
        if (p.x>110.0 && p.x<290.0 && abs(p.y - 176.0)<8.0) {
            let i = u32((p.x - 110.0)/60.0);
            if ((u32(fare.w)&(1u<<i))!=0u) { rgb = mix(vec3f(0.16,0.92,0.73),vec3f(0.03,0.1,0.1),step(0.5,rgb.r)); }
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
            let glyph = sampleSlot(1u,(atlas+q+0.5)/atlasSize).rgb;
            rgb = max(rgb,glyph);
        }
        if (extra) { dx=p.x - 187.0; dy=p.y - 195.0; value=result.y; }
    }
    if (dx>=0.0 && dx<20.0 && dy>=0.0 && dy<16.0) {
        let digit = floor(value/select(1.0,10.0,dx<10.0))%10.0;
        let ink = sampleSlot(1u,(vec2f(digit*10.0+dx%10.0,320.0+dy)+0.5)/atlasSize).rgb;
        rgb = max(rgb,ink);
    }
    let crossing = (fare.y - 22.0)/8.0;
    for (var i=0; i<3; i=i+1) {
        if (f32(i)<=crossing) {
            let dist = length(p-vec2f(346.0+15.0*f32(i),204.0));
            rgb += vec3f(0.2,1.0,0.78)*(1.0-smoothstep(2.0,5.0,dist)+0.33*exp(-dist*0.14));
        }
    }

        if (p.x>250.0 && p.x<305.0 && abs(p.y - 204.0)<10.0) { rgb *= select(1.0+0.19*sin(t*6.0),0.58,spinning); }
        if (p.y<57.0 && paid) { rgb += vec3f(0.16,0.05,0.01)*(1.0+sin(t*9.0)); }
    }
    let dither = fract((p.x+p.y*3.0)*0.25);
    return vec4f(floor(clamp(rgb,vec3f(0.0),vec3f(1.0))*31.0+dither)/31.0,1.0);
}
