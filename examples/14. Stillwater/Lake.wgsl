// World space in metres, Y up. The eye orbits a fixed point across the water.
fn shade(color: vec4f, uv: vec2f, seconds: f32, breeze: f32, swell: f32, day: f32, view: vec4f, aa: f32, stats: vec4f) -> vec4f {
    let screen = uv*vec2f(1280.0,720.0);
    let t = seconds;
    let theta = radians(view.xy+vec2f(0.0,1.5));
    let cs = cos(theta);
    let sn = sin(theta);
    let right = vec3f(cs.x,0.0,-sn.x);
    let up = vec3f(sn.x*sn.y,cs.y,cs.x*sn.y);
    let forward = cross(right,up);
    let eye = vec3f(0.0,1.65,22.0)-forward*22.0;
    var origin = eye;
    var ray = normalize(forward+right*((screen.x - 640.0)/985.0)+up*((360.0-screen.y)/985.0));
    let angle = (day - 0.25)*6.2831853;
    let elevation = sin(angle);
    let noon = smoothstep(0.24,0.91,elevation);
    let light = smoothstep(-0.22,0.24,elevation);
    let night = 1.0-smoothstep(-0.32,0.0,elevation);
    let sun = normalize(vec3f(-0.055*cos(angle),0.79*elevation,1.0));
    let moon = normalize(vec3f(0.104*cos(angle),-0.26*elevation,1.0));
    let gold = mix(vec3f(1.0,0.64,0.31),vec3f(1.0,0.36,0.15),smoothstep(0.4,0.65,day));
    let haze = mix(vec3f(0.07,0.113,0.19),mix(vec3f(1.0,0.786,0.58),vec3f(0.75,0.877,0.96),noon),light);
    let sea = clamp(swell,0.0,2.0);
    let phase = vec3f(t*1.63,0.6-t*2.17,t*0.83);
    let amp = sea*vec3f(0.036,0.021,0.012);
    let bow = dot(amp,sin(phase-vec3f(0.75,1.5,0.25)));
    let stern = dot(amp,sin(phase+vec3f(0.75,1.5,0.25)));
    let tilt = (stern-bow)/3.0;
    let center = vec3f(1.85+0.08*sin(t*0.49),(bow+stern)*0.5 - 0.045,11.0+0.055*sin(t*0.67));
    // The lantern block also anchors the local glow and contact shadow.
    let lanternBlock = 9.0+44.0*(4.0+9.0*17.0);
    let hasBoat = any(sampleSlot(2u,(vec2f(lanternBlock%1024.0,floor(lanternBlock/1024.0))+0.5)/vec2f(1024.0,512.0)).rgb>vec3f(0.0));
    let axis = normalize(vec3f(0.933,tilt,-0.36));
    let beam = normalize(vec3f(0.36,0.0,0.933));
    let local = transpose(mat3x3f(axis,cross(beam,axis),beam));
    var water = vec3f(0.0);
    var transmission = 1.0;
    var roughness = 0.0;
    var additive = vec3f(0.0);
    // Direct and reflected rays share the same intersection code.
    for (var bounce=0; bounce<2; bounce++) {
        let limit = select(3200.0,origin.y/max(0.00001,-ray.y),ray.y<0.0);
        let start = local*(origin-center)*84.0+vec3f(176.5,4.5,144.5);
        let dir = local*ray;
        let inv = select(vec3f(-1.0),vec3f(1.0),dir>=vec3f(0.0))/max(abs(dir),vec3f(0.000001));
        let low = -start*inv;
        let high = (vec3f(352.0,72.0,288.0)-start)*inv;
        let near = min(low,high);
        let far = max(low,high);
        var travel = max(0.0,max(near.x,max(near.y,near.z)));
        let end = min(limit*84.0,min(far.x,min(far.y,far.z)));
        var hit = false;
        var surface = vec3f(0.0);
        // Empty bricks skip eight cells. Inside a brick step to the next voxel face.
        if travel < end {
            for(var iteration=0;iteration<520;iteration++) {
                let pos = start+dir*(travel+0.001);
                let cell = floor(pos);
                let brick = floor(cell/8.0);
                let address = brick.x+44.0*(brick.y+9.0*brick.z);
                let header = sampleSlot(2u,(vec2f(address%1024.0,floor(address/1024.0))+0.5)/vec2f(1024.0,512.0));
                let base = dot(round(header.rgb*255.0),vec3f(1.0,256.0,65536.0));
                var stride = 8.0;
                if base>0.0 {
                    stride = 1.0;
                    let index = dot(cell-brick*8.0,vec3f(1.0,8.0,64.0));
                    let word = base+floor(index/4.0);
                    let packed = sampleSlot(2u,(vec2f(word%1024.0,floor(word/1024.0))+0.5)/vec2f(1024.0,512.0));
                    let value = round(packed[u32(index)%4u]*255.0);
                    if value>0.0 {
                        let level = (value%32.0)/32.0;
                        var wood = vec3f(1.0,0.48,0.23);
                        if value>=32.0 { wood=vec3f(0.54,0.83,0.87); }
                        if value>=64.0 { wood=vec3f(1.0,0.74,0.39); }
                        surface = wood*level*mix(vec3f(0.24,0.36,0.54),vec3f(1.0),light);
                        if value>=96.0 { surface=vec3f(1.0,0.92,0.54); }
                        hit=true;
                        break;
                    }
                }
                let boundary = (floor(pos/stride)+step(vec3f(0.0),dir))*stride;
                let next = (boundary-start)*inv;
                travel=max(travel+0.001,min(next.x,min(next.y,next.z)));
                if travel>=end { break; }
            }
            let lantern = vec3f(79.5,38.5,136.5)-start;
            let d = length(lantern-dir*clamp(dot(lantern,dir),0.0,travel));
            if hasBoat { additive += transmission*vec3f(1.0,0.42,0.07)*(1.0 - 0.8*noon)*(exp(-d/12.0)*0.57+exp(-d/4.0)*1.6); }
        }
        // Walk the logarithmic terrain grid. The first 64 levels also
        // contain sparse blocks of needles, branches and trunks.
        if !hit {
            var z = 16.0;
            let heading = ray.xy/ray.z;
            let offset = origin.xy-origin.z*heading;
            let stopZ = origin.z+limit*ray.z;
            for(var group=0;group<19;group++) {
                if z>stopZ || (group>=8 && heading.y>0.43) { break; }
                // Match the fine walk's rounding even when skipping a group.
                var nextZ = z;
                for (var k=0;k<8;k++) { nextZ *= 1.0273678; }
                // Grid coordinates vary monotonically with reciprocal depth.
                // Bound the entire interval, including rays starting in the lake.
                let first = (heading+offset/z)*1024.0;
                let last = (heading+offset/nextZ)*1024.0;
                let column = floor(1024.0+0.5*(first.x+last.x));
                let radius = abs(first.x-last.x)*0.5;
                let bounds = sampleSlot(1u,(vec2f(column,172.0+f32(group))+0.5)/vec2f(2048.0,1024.0));
                let narrow = select(bounds.g,bounds.r,radius<3.9);
                let wide = select(bounds.a,bounds.b,radius<63.9);
                let bound = select(wide,narrow,radius<15.9);
                if nextZ<origin.z || (radius<255.9 && bound<1.0 &&
                    (bound==0.0 || min(first.y,last.y)>bound*510.0+0.01)) {
                    z=nextZ;
                    continue;
                }
                for(var layer=group*8;layer<min(group*8+8,148);layer++) {
                    let distance = (z-origin.z)/ray.z;
                    if distance>limit { break; }
                    if distance>=0.0 {
                        let point = origin+ray*distance;
                        let grid = floor(point.xy*(1024.0/z))+vec2f(1024.0,0.0);
                        if grid.x>=0.0 && grid.x<2048.0 && grid.y>=0.0 && grid.y<512.0 {
                            let ground = round(sampleSlot(1u,(vec2f(grid.x,f32(layer))+0.5)/vec2f(2048.0,1024.0))*255.0);
                            let h = (ground.r+256.0*ground.g)/65535.0;
                            let slopeLight = ground.b/255.0;
                            if point.y/z<h {
                                let stone = point.xy/z;
                                let crag = fract(vec2f(stone.x*1.52+stone.y*0.36,stone.y*8.0));
                                let scatter = sampleSlot(1u,vec2f(crag.x,(320.0+127.0*crag.y)/1024.0)).r;
                                let grain = fract(sin(dot(grid,vec2f(43.57,71.37)))*16535.23);
                                let ridgeUV = fract(vec2f(stone.x*5.3+stone.y*1.86,stone.y*16.0));
                                let fissure = sampleSlot(1u,vec2f(ridgeUV.x,(320.0+127.0*ridgeUV.y)/1024.0)).r;
                                let shade = clamp(0.41*slopeLight+0.56*scatter+0.31*(fissure - 0.5)+0.16*(grain - 0.5),0.0,1.0);
                                surface = vec3f(0.038,0.04,0.042)+vec3f(0.52,0.49,0.44)*shade*shade;
                                if ground.a==2.0 { surface=vec3f(0.04,0.09,0.087)+vec3f(0.115,0.2,0.116)*shade; }
                                if ground.a>=3.0 {
                                    surface=mix(vec3f(0.115,0.139,0.21),vec3f(0.67,0.56,0.49),shade);
                                    if stone.y+0.091*scatter+0.046*slopeLight>0.234 && shade>0.47 { surface=vec3f(0.58,0.64,0.74)+vec3f(0.53,0.41,0.32)*shade; }
                                }
                                hit=true;
                            } else if layer<64 {
                                let block = floor(grid/16.0);
                                let idx = block.x+128.0*block.y;
                                let address = vec2f(idx%2048.0,192.0+2.0*f32(layer)+floor(idx/2048.0));
                                let header = sampleSlot(1u,(address+0.5)/vec2f(2048.0,1024.0));
                                let base = dot(round(header.rgb*255.0),vec3f(1.0,256.0,65536.0));
                                if base>0.0 {
                                    let index = dot(grid-block*16.0,vec2f(1.0,16.0));
                                    let word = base+floor(index/4.0);
                                    let packed = sampleSlot(1u,(vec2f(word%2048.0,floor(word/2048.0))+0.5)/vec2f(2048.0,1024.0));
                                    let leaf = round(packed[u32(index)%4u]*255.0);
                                    if leaf>0.0 {
                                        surface=vec3f(0.026,0.053,0.065)+vec3f(0.0016,0.0031,0.0019)*leaf;
                                        if leaf>=128.0 { surface=vec3f(0.23,0.147,0.082)*(leaf - 110.0)*0.022; }
                                        if leaf>=180.0 { surface=vec3f(0.47,0.43,0.38)*(leaf - 173.0)*0.014; }
                                        hit=true;
                                    }
                                }
                            }
                            if hit {
                                let mist = (1.0-exp(-distance*0.0048))*(1.0 - 0.84*smoothstep(0.0,0.32,point.y/z));
                                surface *= mix(vec3f(0.095,0.19,0.32),mix(vec3f(1.1,0.88,0.74),vec3f(1.0),noon),light);
                                surface=mix(surface,haze,mist);
                                break;
                            }
                        }
                    }
                    z*=1.0273678;
                }
                if hit { break; }
                z=nextZ;
            }
        }
        let sd = length(ray-sun);
        let md = length(ray-moon);
        if !hit && ray.y>=0.0 {
            let altitude = smoothstep(0.0,0.49,ray.y);
            let sky = mix(vec3f(0.009,0.018,0.065),mix(vec3f(0.42,0.49,0.66),vec3f(0.089,0.39,0.76),noon),light);
            surface=mix(haze,sky,altitude);
            let cloudUV = fract(vec2f(ray.x*0.31+0.0007*t,ray.y*5.3)/ray.z);
            let clouds = sampleSlot(1u,vec2f(cloudUV.x,(320.0+cloudUV.y*127.0)/1024.0)).r;
            surface = mix(surface,mix(vec3f(1.0,0.79,0.62),vec3f(0.96,0.97,1.0),noon),smoothstep(0.51,0.93,clouds)*light*altitude*0.55);
            let stars = ray.xy/ray.z*165.0;
            let seed = fract(sin(dot(floor(stars),vec2f(41.37,89.53)))*1719.5);
            surface += night*smoothstep(0.94,1.0,seed)*(1.0-smoothstep(0.0,0.16,length(fract(stars) - 0.5)));
            // Only a ray that reaches the sky can see a glint.
            surface += gold*light*roughness*exp(-sd*sd*265.0);
            surface += light*gold*(0.66*exp(-sd*14.0)+0.55*exp(-sd*48.0));
            surface += night*vec3f(0.42,0.58,1.0)*exp(-md*33.0);
            surface=mix(surface,vec3f(1.0,0.99,0.86),1.0-smoothstep(0.021,0.023,sd));
            surface=mix(surface,vec3f(0.89,0.95,1.0),night*(1.0-smoothstep(0.014,0.016,md)));
        }
        if hit || ray.y>=0.0 {
            water = surface*transmission+additive;
            break;
        }
        origin += ray*limit;
        let plane = origin.xz*61.0;
        let depth = clamp(-ray.y*2.6,0.0,1.0);
        let fade = smoothstep(0.0,0.16,depth);
        let wind = clamp(breeze, 0.0, 2.0);
        // Sum three moving bands of periodic wave slopes. Fade short waves
        // where the projected footprint would skip over whole crests.
        var waveSlope = vec2f(0.0);
        var crest = 0.0;
        if wind>0.0 {
            for (var band = 0u; band < 3u; band++) {
                var scale = vec2f(0.0011,0.00135);
                var velocity = vec2f(0.016,0.031);
                var weight = 0.78;
                if band == 1u {
                    scale = vec2f(0.0037,0.0044);
                    velocity = vec2f(-0.034,0.048);
                    weight = 0.66*smoothstep(0.0,0.36,depth);
                }
                if band == 2u {
                    scale = vec2f(0.009,0.012);
                    velocity = vec2f(0.044,-0.067);
                    weight = 0.46*smoothstep(0.21,0.78,depth);
                }
                // Slot sampling uses nearest texels. Interpolate across the seam too.
                let q = fract(plane*scale+t*velocity)*256.0;
                let base = floor(q)+vec2f(0.5);
                let f = fract(q);
                let row0 = mix(sampleSlot(3u,base/256.0),sampleSlot(3u,fract((base+vec2f(1.0,0.0))/256.0)),f.x);
                let row1 = mix(sampleSlot(3u,fract((base+vec2f(0.0,1.0))/256.0)),sampleSlot(3u,fract((base+vec2f(1.0))/256.0)),f.x);
                let field = mix(row0,row1,f.y).rgb - 0.5;
                waveSlope += weight*field.xy;
                crest += weight*field.z;
            }
        }
        let gust = 0.84+0.16*sin(plane.y*0.036+t*0.56+sin(plane.x*0.017));
        let normal = normalize(vec3f(waveSlope.x*0.05*gust*wind*fade,1.0,waveSlope.y*0.111*gust*wind*fade));
        let fresnel = 0.02+0.98*pow(1.0-clamp(-dot(ray,normal),0.0,1.0),5.0);
        let hullDistance = local*(origin-center);
        let occlusion = exp(-pow(abs(hullDistance.x)*0.56,6.0) - 2.9*hullDistance.z*hullDistance.z);
        transmission = sqrt(fresnel)*(1.0 - select(0.0,0.34*occlusion,hasBoat));
        let lake = mix(vec3f(0.14,0.32,0.36),vec3f(0.016,0.118,0.148),depth)*(0.19+0.81*light);
        additive += lake*(1.0-transmission)+vec3f(0.12,0.19,0.24)*wind*fade*max(0.0,crest - 0.1)*light;
        ray=reflect(ray,normal);
        ray.y=max(ray.y,0.0001);
        roughness = fade*wind*0.46;
    }
    // Quality picker. Each 5x5 glyph is packed into a single word.
    if view.z>0.0 && screen.x>=18.0 && screen.x<302.0 && screen.y>=598.0 && screen.y<694.0 {
        let section = floor((screen.x - 18.0)/71.0);
        let pos = vec2f(screen.x - 53.5-section*71.0,screen.y - 660.0);
        var tile = mix(water,vec3f(0.028,0.055,0.098),0.9);
        var label = vec3f(0.94,0.96,0.99);
        if section==round(aa) {
            tile=vec3f(0.99,0.74,0.41);
            label=vec3f(0.06,0.09,0.13);
        }
        let bounds = abs(pos)-vec2f(24.0,20.0);
        let mask = length(max(bounds,vec2f(0.0))) - 10.0;
        var result = mix(water,tile,1.0-smoothstep(-1.0,0.0,mask));
        let title = screen.y<626.0;
        let letters = select(3.0,4.0,section==3.0);
        let textPos = select(pos+vec2f(letters*6.0,5.0),screen-vec2f(136.0,604.0),title);
        let grid = floor(textPos*0.5);
        let col = floor(grid.x/6.0);
        if grid.y>=0.0 && grid.y<5.0 && grid.x>=0.0 && col<select(letters,4.0,title) && grid.x%6.0<5.0 {
            var glyphs = array<u32,17>(15255086u,33061392u,33061392u,17318431u,15255086u,18405034u,18732593u,33061407u,32032318u,18415153u,32641183u,16277039u,18415153u,33061392u,18157905u,15269425u,15269425u);
            let glyph = glyphs[u32(select(section*3.0,13.0,title)+col)];
            let bit = 24u-u32(grid.y*5.0+grid.x%6.0);
            if ((glyph>>bit)&1u)!=0u { result=select(label,vec3f(1.0),title); }
        }
        water=mix(water,result,view.z);
    }
    // Keep the controls in screen space, independent of the view offset.
    if view.z > 0.0 && screen.y > 622.0 {
        let q = screen-vec2f(640.0,660.0);
        let d = abs(q)-vec2f(308.0,16.0);
        let box = length(max(d,vec2f(0.0)))+min(max(d.x,d.y),0.0) - 18.0;
        let ink = vec3f(0.94,0.96,0.99);
        var panel = mix(water,vec3f(0.028,0.055,0.098),0.89);
        panel += (0.14*smoothstep(-2.0,0.0,box));
        let button = vec2f(screen.x - 350.0,q.y);
        let pause = abs(abs(button.x) - 4.0)<2.2 && abs(button.y)<9.0;
        let play = button.x > -5.0 && abs(button.y)<(10.0-button.x)*0.65;
        if select(pause,play,view.w>0.5) { panel = ink; }
        if abs(screen.x - 476.0)<0.65 && abs(q.y)<14.0 { panel += 0.18; }
        // Seven-segment 24 hour clock.
        let minutes = min(u32(day*1440.0),1439u);
        let hour = minutes/60u;
        let digits = vec4u(hour/10u,hour%10u,(minutes%60u)/10u,minutes%10u);
        let cx = screen.x - 422.0;
        if length(vec2f(cx,abs(q.y) - 5.0))<1.8 { panel = ink; }
        if abs(cx)>4.0 && abs(cx)<39.0 {
            let index = min(3u,u32((cx+39.0)/19.5));
            let x = cx-vec4f(-29.0,-12.0,12.0,29.0)[index];
            let y = q.y;
            var masks = array<u32,10>(63u,6u,91u,79u,102u,109u,125u,7u,127u,111u);
            let mask = masks[digits[index]];
            let h = select(64u,select(1u,8u,y>0.0),abs(y)>4.5);
            let v = select(select(32u,16u,y>0.0),select(2u,4u,y>0.0),x>0.0);
            if ((mask&h)!=0u && abs(x)<4.6 && min(abs(y),abs(abs(y) - 9.0))<1.15)
                || ((mask&v)!=0u && abs(abs(x) - 5.0)<1.12 && abs(abs(y) - 4.5)<3.8) { panel = ink; }
        }
        let fraction = (screen.x - 500.0)/440.0;
        if fraction>=0.0 && fraction<=1.0 {
            let skyBand = mix(vec3f(0.35,0.43,0.72),vec3f(1.0,0.63,0.31),smoothstep(0.12,0.25,min(fraction,1.0-fraction)));
            let band = mix(skyBand,vec3f(0.66,0.90,1.0),smoothstep(0.25,0.45,min(fraction,1.0-fraction)));
            if abs(q.y)<3.0 { panel = band; }
            if abs(fract(fraction*24.0+0.5) - 0.5)<0.04 && abs(q.y - 10.0)<2.0 { panel += 0.35; }
        }
        let knob = length(vec2f(screen.x - 500.0-day*440.0,q.y));
        panel = mix(panel,ink,1.0-smoothstep(8.0,9.5,knob));
        water = mix(water,panel,view.z*(1.0-smoothstep(-1.0,0.0,box)));
    }
    // Window output properties, shared by the desktop and web players.
    if stats.y>0.0 && screen.y<76.0 && screen.x<486.0 {
        let d = abs(screen-vec2f(248.0,43.0))-vec2f(220.0,17.0);
        let opacity = 1.0-smoothstep(10.0,12.0,length(max(d,vec2f(0.0))));
        let point = floor((screen-vec2f(34.0,33.0))/4.0);
        let column = floor(point.x/6.0);
        var ink = mix(water,vec3f(0.024,0.048,0.083),0.82);
        if column>=0.0 && column<18.0 && point.y>=0.0 && point.y<5.0 && point.x%6.0<5.0 {
            let fps = u32(clamp(round(stats.x),0.0,999.0));
            let w = u32(stats.y);
            let h = u32(stats.z);
            var text = array<u32,18>(
                select(14u,fps/100u,fps>=100u),select(14u,(fps/10u)%10u,fps>=10u),
                select(15u,fps%10u,fps>0u),14u,10u,11u,12u,14u,
                select(14u,w/10000u,w>=10000u),select(14u,w/1000u%10u,w>=1000u),
                w/100u%10u,w/10u%10u,w%10u,13u,select(14u,h/1000u%10u,h>=1000u),
                h/100u%10u,h/10u%10u,h%10u);
            var glyphs = array<u32,20>(15255086u,4591758u,31504927u,31504446u,18414625u,33060926u,15235630u,32540804u,15252014u,15252526u,33061392u,32045584u,16267326u,332096u,0u,14336u,4u,16277039u,18400814u,18732593u);
            let glyph = glyphs[text[u32(column)]];
            let bit = 24u-u32(point.y*5.0+point.x%6.0);
            if ((glyph>>bit)&1u)!=0u { ink=select(vec3f(0.93,0.96,1.0),vec3f(1.0,0.76,0.45),column<3.0); }
        }
        water=mix(water,ink,opacity);
    }
    return vec4f(water,1.0);
}
