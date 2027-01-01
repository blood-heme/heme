@"#include <metal_stdlib>\n"
HEME_MSL(
using namespace metal;
float4 straight(float4 c) {
    if (c.a > 0) c.rgb /= c.a;
    return c;
}
kernel void storeTarget(texture2d<float,access::read> src [[texture(0)]],
    device uint *atlas [[buffer(0)]], constant uint &base [[buffer(1)]],
    uint2 xy [[thread_position_in_grid]]) {
    if (xy.x >= src.get_width() || xy.y >= src.get_height()) return;
    uint4 c = uint4(round(saturate(straight(src.read(xy))) * 255.0f));
    atlas[base + xy.y*src.get_width()+xy.x] = c.r | (c.g<<8) | (c.b<<16) | (c.a<<24);
}
struct HemeSamples {
    texture2d<float,access::read> previous;
    float2 objectCoord;
    bool post;
    device const uint *table;
    device const uint *atlas;
    float4 read(uint slot, float2 coord) const {
        if (post && slot == 0) {
            uint2 size = uint2(previous.get_width(),previous.get_height());
            return straight(previous.read(min(uint2(clamp(coord,0.0f,1.0f)*float2(size)),size-1u)));
        }
        if (slot >= table[0]) return float4(0);
        device const uint *image = table+1+3*slot;
        uint2 size = uint2(image[0],image[1]);
        if (any(size == uint2(0))) return float4(0);
        uint2 xy = min(uint2(clamp(coord,float2(0),float2(1))*float2(size)),size-1u);
        return unpack_unorm4x8_to_float(atlas[image[2]+xy.y*size.x+xy.x]);
    }
};
HEME_CUSTOM_FUNCTIONS;
float4 customShade(float4 color, float2 uv, device const uint *p, HemeSamples samples) {
    HEME_CUSTOM_CALLS;
    return color;
}
float4 paintUV(float4 color, device const uint *words, uint b, uint mode, float2 uv, float2 objectCoord, device const uint *texels, texture2d<float,access::read> previous) {
    device const uint *s = words+b;
    if (s[11] & 0x40000000u) {
        uint table = words[5+12*words[3]+(b-4)/12];
        return customShade(color,uv,words+table+1+3*words[table],HemeSamples{previous,objectCoord,mode < 4 && s[10] < 4 && s[4] == 0,words+table,texels})*unpack_unorm4x8_to_float(s[9]);
    }
    float3 effect = color.rgb;
    if (mode == 1) effect = float3(floor(dot(color.rgb*255.0,float3(54,183,19))/256.0+0.5)/255.0);
    if (mode == 2) effect = 1.0-color.rgb;
    if (mode == 3) {
        float steps = float(max(2u,(s[11] & 0x1fffffffu)>>8)-1);
        effect = round(color.rgb*steps)/steps;
    }
    color.rgb = mix(color.rgb,effect,float(s[11]&255)/255.0);
    return color * unpack_unorm4x8_to_float(s[9]);
}
float4 paint(float4 color, device const uint *words, uint b, uint mode, float2 uv, device const uint *texels, texture2d<float,access::read> previous) {
    return paintUV(color,words,b,mode,uv,uv,texels,previous);
}
    float param(device const uint *words, uint b) { return as_type<float>(words[b]); }
    float2 origin(device const uint *words, uint b) { return float2(param(words,b),param(words,b+1)); }
    float3 center3(device const uint *words, uint b) { return float3(origin(words,b),param(words,b+2)); }
    float field(device const uint *words, uint b, float3 v) {
      auto kind = words[b+10];
      if (kind == 4u) { return length(v)-1.0f; }
      auto y = v.y*param(words,b+5)-v.z*param(words,b+4);
      auto z = v.y*param(words,b+4)+v.z*param(words,b+5);
      auto p = abs(float2(v.x*param(words,b+7)-z*param(words,b+6),v.x*param(words,b+6)+z*param(words,b+7)));
      auto side = max(p.x,p.y);
      if (kind == 5u) { return max(side,abs(y))-0.70f; }
      if (kind == 8u) { return length(float2(length(p)-0.71f,y))-0.29f; }
      auto base = side;
      if (kind == 6u) { base = max(side,(p.x+p.y)*0.70710678f); }
      return max(y-0.8f,(base-0.45f*(y+1.0f))*0.91f);
    }
    float2 meshUV(device const uint *words, uint b, float3 v) {
      auto kind = words[b+10];
      auto y = v.y*param(words,b+5)-v.z*param(words,b+4);
      auto w = v.y*param(words,b+4)+v.z*param(words,b+5);
      auto x = v.x*param(words,b+7)-w*param(words,b+6);
      auto z = v.x*param(words,b+6)+w*param(words,b+7);
      auto r = length(float2(x,z));
      auto turn = 0.15915494309f;
      auto u = 0.5f;
      if (r > 0.000001f) { u += atan2(x,z)*turn; }
      if (kind == 4u) { return float2(u,0.5f+atan2(y,r)*turn*2.0f); }
      if (kind == 8u) { return float2(u,0.5f+atan2(y,r-0.71f)*turn); }
      if (kind == 5u) {
        if (abs(y) >= max(abs(x),abs(z))) { return float2(0.5f)+float2(x,z)/1.4f; }
        auto side = x*sign(z);
        if (abs(x) > abs(z)) { side = -z*sign(x); }
        return float2(0.5f)+float2(side,y)/1.4f;
      }
      if (y >= 0.799f) { return float2(0.5f)+float2(x,z)/1.62f; }
      return float2(u,(y+1.0f)/1.8f);
    }
    uint samplerImage(device const uint *words, uint b, uint slot) {
      if (!(words[b+11] & 0x80000000u)) return 0;
      uint table = words[5+12*words[3]+(b-4)/12];
      if (slot >= words[table]) return 0;
      uint image = table+1+3*slot;
      return words[image] && words[image+1] ? image : 0;
    }
    float4 solids(device const uint *words, device const uint *texels, float2 pixel, texture2d<float,access::read> previous) {
      auto nearest = -1e30f;
      auto hit = 0u;
      auto point = float3(0);
      auto end = 4u+12u*words[3];
      auto halfSize = float2(float(words[0]),float(words[1]))*0.5f;
      auto offset = pixel-halfSize;
      auto eye = float3(halfSize,1e30f);
      auto slope = float2(0);
      auto plane = pixel;
      if (words[14] == 10u) {
        eye = center3(words,4u);
        auto focal = param(words,7u);
        if (focal > 0.0f) {
          slope = offset/focal;
          plane = eye.xy;
        } else { plane = eye.xy+offset/param(words,8u); }
      }
      auto dz = 1.0f/sqrt(1.0f+dot(slope,slope));
      for (auto b = 4u; b < end; b += 12u) {
        auto kind = words[b+10];
        if (kind < 4u) { break; }
        if (kind >= 9u) { continue; }
        auto size = param(words,b+3);
        auto center = center3(words,b);
        auto xy = (plane-center.xy+slope*(eye.z-center.z))/size;
        if (any(abs(xy)>float2(1.4f)+abs(slope)*1.4f)) { continue; }
        auto z = min(1.4f,(eye.z-center.z)/size);
        for (auto j = 0; j < 72 && z >= -1.4f; j++) {
          auto q = float3(xy-slope*z,z);
          auto d = field(words,b,q);
          if (d < 0.001f) {
            auto depth = param(words,b+2)+z*size;
            if (depth > nearest) { nearest = depth; hit = b; point = q; }
            break;
          }
          z -= d*dz;
        }
      }
      if (hit == 0u) { return float4(0); }
      auto e = float3(0.002f,0,0);
      auto n = normalize(float3(field(words,hit,point+e)-field(words,hit,point-e),
        field(words,hit,point+e.yxz)-field(words,hit,point-e.yxz),
        field(words,hit,point+e.yzx)-field(words,hit,point-e.yzx)));
      auto rgb = float3(0.15f);
      auto lit = false;
      for (auto b = 4u; b < end; b += 12u) {
        if (words[b+10] != 9u) { continue; }
        lit = true;
        auto delta = center3(words,b)-float3(plane+slope*(eye.z-nearest),nearest);
        auto dist = max(dot(delta,delta),0.001f);
        auto power = max(dot(n,delta)/sqrt(dist),0.0f)*param(words,b+3)/(1.0f+dist/250000.0f);
        rgb += power*unpack_unorm4x8_to_float(words[b+9]).rgb;
      }
      if (!lit) { rgb += float3(0.85f*max(dot(n,normalize(float3(-0.5f,-0.7f,1))),0.0f)); }
      auto image = samplerImage(words,hit,0);
      auto color = float4(min(rgb,float3(1)),1);
      if (image != 0u) {
        auto uv = clamp(meshUV(words,hit,point),float2(0),float2(1));
        auto size = uint2(words[image],words[image+1]);
        auto xy = min(uint2(uv*float2(size)),size-uint2(1));
        color *= unpack_unorm4x8_to_float(texels[words[image+2]+xy.y*size.x+xy.x]);
      }
      return paint(color,words,hit,words[hit+8]&255u,meshUV(words,hit,point),texels,previous);
    }
float2 deformVertex(float2 position, float2 corner, device const uint *p) {
    HEME_VERTEX_CALLS;
    return position;
}
struct Vertex { float4 position [[position]]; uint index [[flat]]; float2 local; };
vertex Vertex sprite_vertex(uint v [[vertex_id]], uint i [[instance_id]],
                            device const uint *words [[buffer(0)]]) {
    device const uint *s = words + 4 + i*12;
    float2 origin = float2(as_type<float>(s[0]), as_type<float>(s[1]));
    float2 extent = float2(s[7], s[8]) * as_type<float>(s[2]);
    float2 corner = float2(v & 1, v >> 1);
    if (s[10]>=4) return Vertex{float4(corner*2-1,0,1),i,corner};
    float2 position = origin + corner*extent;
    if (s[4] && (s[11]&0x40000000u)) {
        uint table = words[5+12*words[3]+i];
        position = deformVertex(position,corner,words+table+1+3*words[table]);
    }
    float2 p = position / float2(words[0],words[1]);
    return Vertex{float4(p.x*2-1, 1-p.y*2, 0, 1), i,corner};
}
fragment float4 sprite_fragment(Vertex in [[stage_in]], device const uint *words [[buffer(0)]],
                                device const uint *texels [[buffer(1)]], texture2d<float,access::read> previous [[texture(0)]], constant float &scale [[buffer(2)]]) {
    device const uint *s = words + 4 + in.index*12;
    float2 origin = float2(as_type<float>(s[0]), as_type<float>(s[1]));
    float2 pixel = in.position.xy / scale;
    if (s[10]>=4) return solids(words,texels,pixel,previous);
    if (s[4]==0) {
        uint2 xy = uint2(pixel);
        float4 c;
        if (previous.get_width() > words[0]) {
            xy *= 2;
            c = (previous.read(xy)+previous.read(xy+uint2(1,0))+previous.read(xy+uint2(0,1))+previous.read(xy+uint2(1,1)))*0.25f;
        } else c = previous.read(xy);
        return paint(straight(c),words,4+in.index*12,s[10],pixel/float2(words[0],words[1]),texels,previous);
    }
    float2 uv = floor((s[11]&0x40000000u) ? in.local*float2(s[7],s[8]) : (pixel-origin)/as_type<float>(s[2]));
    if (any(uv < 0.0) || any(uv >= float2(s[7],s[8]))) discard_fragment();
    if (s[11]&0x20000000u) {
        device const uint *meta = words + words[5+12*words[3]+in.index]-8;
        float2 span = float2(meta[0],meta[1]);
        float2 tile = float2(as_type<float>(meta[2]),as_type<float>(meta[3]));
        float2 local = uv+0.5f;
        float2 st = select(local/float2(s[7],s[8]),fract(local/max(tile,float2(1))),tile>0);
        float2 obj = (local+float2(meta[4],meta[5]))/float2(meta[6],meta[7]);
        float4 color = float4(1);
        float2 coord = st;
        if (s[4]!=0xfffffffdu) {
            uint table = words[5+12*words[3]+in.index];
            uint2 xy = uint2(s[5],s[6])+min(uint2(st*span),uint2(meta[0]-1,meta[1]-1));
            color = unpack_unorm4x8_to_float(texels[s[3]+xy.y*s[4]+xy.x]);
            coord = (float2(s[5],s[6])+st*span)/float2(s[4],words[table+2]);
        }
        return paintUV(color,words,4+in.index*12,s[10],coord,obj,texels,previous);
    }
    if (s[4] == 0xfffffffeu) {
        uint pos = uint(uv.y)*s[7]+uint(uv.x);
        float4 ink = unpack_unorm4x8_to_float(s[9]);
        ink.a *= float((words[s[3]+pos/4u] >> (8u*(pos%4u))) & 255u)/255.0f;
        return ink;
    }
    if (s[4] == 0xffffffffu) {
        uint row = uint(uv.y);
        uint bit = (row%4u)*5u+4u-uint(uv.x);
        if (((s[5+row/4u] >> bit)&1u)==0u) discard_fragment();
        return unpack_unorm4x8_to_float(s[9]);
    }
    uint image = samplerImage(words,4+in.index*12,0);
    uint stride = image ? words[image] : s[4];
    uint offset = image ? words[image+2] : s[3];
    uint at = offset + (s[6]+uint(uv.y))*stride + s[5]+uint(uv.x);
    float4 color = unpack_unorm4x8_to_float(texels[at]);
    return paint(color,words,4+in.index*12,s[10],(uv+0.5f)/float2(s[7],s[8]),texels,previous);
}
)
