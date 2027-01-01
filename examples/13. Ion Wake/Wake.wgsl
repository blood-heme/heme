// Scene space is 800 x 500. All pulse distances agree with Arena.lua.
fn shade(color: vec4f, uv: vec2f, t: f32, pilot: vec4f, blast: vec4f, status: vec4f,
         k1: vec3f, k2: vec3f, k3: vec3f, k4: vec3f, k5: vec3f, k6: vec3f,
         k7: vec3f, k8: vec3f, k9: vec3f, k10: vec3f, k11: vec3f, k12: vec3f,
         b1: vec4f, b2: vec4f, b3: vec4f, b4: vec4f, b5: vec4f, b6: vec4f, b7: vec4f, b8: vec4f, b9: vec4f, b10: vec4f,
         r1: vec3f, r2: vec3f, r3: vec3f, r4: vec3f, r5: vec3f,
         r6: vec3f, r7: vec3f, r8: vec3f, r9: vec3f, r10: vec3f) -> vec4f {
    let p = uv * vec2f(800.0,500.0);
    let cyan = vec3f(0.05,0.91,1.0);
    let pink = vec3f(1.0,0.055,0.38);
    let violet = vec3f(0.48,0.19,1.0);
    let gold = vec3f(1.0,0.52,0.045);
    let ship = pilot.xy;
    let flight = normalize(pilot.zw+vec2f(0.0001,0.0));
    let offset = p - ship;
    let q = vec2f(dot(offset,flight),dot(offset,vec2f(-flight.y,flight.x)));
    let d = length(offset);
    let demo = status.w < 0.5;
    let center = select(blast.xy,vec2f(400.0,250.0),demo);
    let age = select(blast.z,fract(t*0.48)*0.86,demo);
    let power = 1.0 - smoothstep(0.65,1.12,age);
    let radial = p - center;
    let radius = length(radial);
    let edge = radius - age*select(blast.w,335.0,demo);
    let normal = radial/max(1.0,radius);
    let theta = atan2(radial.y,radial.x+0.0001);
    let wave = power*exp(-abs(edge)*0.031);
    let trail = exp(-abs(q.y)*0.12)*smoothstep(0.0,18.0,-q.x)*exp(-abs(q.x)*0.017);
    // A traveling pressure trough follows each projectile.
    var bolts = array<vec4f,10>(b1,b2,b3,b4,b5,b6,b7,b8,b9,b10);
    var displacement = vec2f(0.0);
    var plasma = vec3f(0.0);
    var paths = array<vec3f,10>(r1,r2,r3,r4,r5,r6,r7,r8,r9,r10);
    var pressure = 0.0;
    for (var j=0; j<10; j=j+1) {
        let path = paths[j];
        if (path.y>=0.34 || status.w!=1.0) { continue; }
        let bolt = bolts[j];
        let rel = p - bolt.xy;
        let across = vec2f(-bolt.w,bolt.z);
        let along = -dot(rel,bolt.zw);
        let side = dot(rel,across);
        if (along < -12.0 || along>path.x+8.0 || abs(side)>66.0) { continue; }
        // Each point along the flight path starts spreading as the bolt passes.
        let elapsed = max(0.0,along)/760.0+path.y;
        let envelope = (1.0 - smoothstep(0.035,0.34,elapsed))*
            smoothstep(-4.0,12.0,along)*smoothstep(-8.0,20.0,path.x - along);
        let crest = abs(side) - (3.0+183.0*elapsed);
        let wavelet = envelope*exp(-abs(crest)*0.095);
        displacement += across*sign(side)*wavelet*9.0*cos(crest*0.245);
        pressure += wavelet;
        plasma += cyan*wavelet*0.11*exp(-abs(crest)*0.32);
        if (path.z>0.5) {
            let dash = length(vec2f(max(abs(along - 6.0) - 7.0,0.0),side));
            plasma += cyan*0.39*exp(-dash*0.18)+vec3f(1.5,2.3,2.7)*exp(-dash*0.88);
        }
    }
    let swell = select(power*exp(-abs(edge+54.0)*0.012),0.0,demo);
    let echo = sin(edge*0.076+sin(theta*9.0)*0.6);
    let deform = p - displacement - normal*(wave*25.0+swell*echo*46.0) - offset*exp(-d*0.035)*0.63
                    + vec2f(3.7*sin(p.y*0.025+t),3.4*cos(p.x*0.022 - t));
    let g = abs(fract(deform/26.0+0.5) - 0.5)*26.0;
    let grid = min(g.x,g.y);
    let tint = mix(vec3f(0.04,0.29,0.65),vec3f(0.48,0.09,0.78),uv.x);
    var rgb = vec3f(0.012,0.021,0.067)+tint*(0.032+0.065*pow(abs(sin(uv.x*5.0+uv.y*3.0)),2.0));
    rgb += (tint+cyan*wave*1.8)*(0.24*exp(-grid*1.6)+0.48*exp(-length(g)*1.35));
    rgb += plasma+cyan*pressure*0.42*exp(-grid*1.3)+swell*(mix(violet,cyan,0.5+0.5*echo)*
        (0.18+1.5*exp(-grid*1.1)+0.8*pow(abs(echo),22.0)));
    let dust = p+vec2f(t*7.0,-t*3.0);
    let cell = floor(dust/19.0);
    let seed = fract(sin(dot(cell,vec2f(45.835,91.7)))*7214.9);
    let spark = length(fract(dust/19.0) - vec2f(seed,fract(seed*17.5)))*19.0;
    rgb += vec3f(0.48,0.6,1.0)*exp(-spark*2.1)*(0.45+0.4*sin(t*2.0+seed*30.0));
    // Expanding double wavefront, radial filaments and a fading afterimage.
    let fringe = abs(edge+10.0+2.0*sin(17.0*theta+t*10.0));
    rgb += power*(cyan*(1.9*exp(-abs(edge)*0.62)+0.35*exp(-abs(edge)*0.059))+
                  violet*1.8*exp(-fringe*0.52)+vec3f(0.95)*exp(-abs(edge)*1.85));
    rgb += cyan*wave*(0.09+0.12*sin(theta*83.0+t*8.0));
    var enemies = array<vec3f,12>(k1,k2,k3,k4,k5,k6,k7,k8,k9,k10,k11,k12);
    for (var i=0; i<12; i=i+1) {
        let enemy = enemies[i];
        let delta = p - enemy.xy;
        let r = length(delta);
        if (r > 148.0) { continue; }
        let kind = i%3;
        let hue = select(select(pink,violet,kind==1),gold,kind==2);
        if (enemy.z>0.0) {
            let fade = 1.0 - smoothstep(0.0,0.67,enemy.z);
            let shock = abs(r - enemy.z*235.0);
            rgb += hue*fade*(0.19*exp(-shock*0.52)+0.04*exp(-shock*0.09));
        } else {
            let angle = t*(0.9+0.45*f32(kind))+f32(i)*2.4;
            let axis = vec2f(cos(angle),sin(angle));
            let local = abs(vec2f(dot(delta,axis),dot(delta,vec2f(-axis.y,axis.x))));
            var line = abs(local.x+local.y - 12.0)*0.707;
            if (kind==1) { line = abs(max(local.x,local.x*0.5+local.y*0.866) - 10.0); }
            if (kind==2) { line = abs(max(local.x+0.58*local.y,local.y+local.x*0.58) - 11.0); }
            let core = abs(r - 3.0);
            rgb += hue*(1.65*exp(-line*0.85)+0.55*exp(-line*0.17)+0.93*exp(-core*1.55));
            rgb += vec3f(0.85)*exp(-line*2.4)+hue*0.22*exp(-r*0.06);
        }
    }
    if (status.w < 1.5) {
        let wing = abs(abs(q.y) - (14.0 - q.x)*0.42);
        let tail = abs(q.x+4.0+0.54*abs(q.y));
        let shipLine = min(max(wing,max(-10.0 - q.x,q.x - 14.0)),max(tail,abs(q.y) - 10.0));
        rgb += cyan*(2.4*exp(-abs(shipLine)*0.9)+0.55*exp(-d*0.06))+vec3f(1.0)*exp(-abs(shipLine)*1.4);
        rgb += (cyan+violet*0.6)*trail*(1.0+0.4*sin(q.x*0.45+t*28.0));
        let meter = abs(d - 21.0);
        if (atan2(offset.x,-offset.y+0.0001)+3.141593 < 6.283186*status.x) {
            rgb += cyan*exp(-meter*1.3)*0.85;
        }
        rgb += pink*status.z*exp(-abs(d - 26.0)*0.55);
    }
    // The last stretch of the charge makes a short white flash on the hull.
    let charged = 1.0 - smoothstep(0.0,0.09,1.0 - status.x);
    rgb += cyan*charged*0.15*exp(-abs(d - 21.0)*0.18);
    let wall = min(min(p.x - 8.0,792.0 - p.x),min(p.y - 40.0,460.0 - p.y));
    if (wall < 0.0) { rgb = mix(rgb,vec3f(0.009,0.016,0.05),smoothstep(0.0,9.0,-wall)); }
    rgb += mix(cyan,violet,uv.x)*(0.75*exp(-abs(wall)*1.4)+0.11*exp(-abs(wall)*0.17));
    rgb += pink*max(0.0,status.z - 0.7)*exp(-abs(wall)*0.026);
    if (p.y>474.0 && p.y<482.0 && p.x>575.0 && p.x<772.0 && fract((p.x - 575.0)/39.4)<0.93) {
        rgb += cyan*select(0.13,0.95,(p.x - 575.0)/197.0<status.x);
    }
    if (p.y>14.0 && p.y<24.0 && p.x>709.0 && p.x<775.0 && fract((p.x - 709.0)/22.0)<0.8) {
        rgb += pink*select(0.13,1.0,floor((p.x - 709.0)/22.0)<status.y);
    }
    if (status.w!=1.0) {
        let panel = max(abs(p.x - 400.0) - 173.0,abs(p.y - 248.0) - 67.0);
        if (panel<0.0) { rgb = mix(rgb,vec3f(0.014,0.028,0.086),0.985); }
        rgb += mix(cyan,violet,uv.x)*exp(-abs(panel)*1.55);
    }
    // Preserve the neon cores without washing out the thin geometry.
    return vec4f(rgb/(1.0+0.16*rgb),1.0);
}
