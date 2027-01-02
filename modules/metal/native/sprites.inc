@"#include <metal_stdlib>\n"
@"#ifdef HEME_PREVIEW\n"
@"#define HEME_NAV_ARG , constant float *nav [[buffer(1)]]\n"
@"#define HEME_NAV(...) if (nav[2] > 0) { __VA_ARGS__ }\n"
@"#else\n"
@"#define HEME_NAV_ARG\n"
@"#define HEME_NAV(...)\n"
@"#endif\n"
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
    float2 size(uint slot) const {
        if (post && slot == 0) return float2(previous.get_width(),previous.get_height());
        if (slot >= table[0]) return float2(0);
        device const uint *image = table+1+3*slot;
        return float2(image[0],image[1]);
    }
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
    uint samplerImage(device const uint *words, uint b, uint slot) {
      if (!(words[b+11] & 0x80000000u)) return 0;
      uint table = words[5+12*words[3]+(b-4)/12];
      if (slot >= words[table]) return 0;
      uint image = table+1+3*slot;
      return words[image] && words[image+1] ? image : 0;
    }
    // Triangle-list corners on one face of the procedural mesh.
    struct Geometry { float3 p, n; float2 uv; };
    Geometry geometry(uint kind, uint v) {
      auto face = v / 6u;
      auto k = v % 6u;
      auto u = select(0.0f,1.0f,k == 1u || k == 4u || k == 5u);
      auto h = select(0.0f,1.0f,k == 2u || k == 3u || k == 5u);
      auto st = float2(u,h);
      auto turn = 6.28318530718f;
      if (kind == 5u) {
        auto a = (u-0.5f)*1.4f;
        auto c = (h-0.5f)*1.4f;
        auto s = select(1.0f,-1.0f,(face & 1u) == 1u);
        if (face < 2u) { return Geometry{float3(s*a,c,s*0.7f),float3(0.0f,0.0f,s),st}; }
        if (face < 4u) { return Geometry{float3(s*0.7f,c,-s*a),float3(s,0.0f,0.0f),st}; }
        return Geometry{float3(a,s*0.7f,c),float3(0.0f,s,0.0f),st};
      }
      if (kind == 6u || kind == 7u) {
        auto sides = select(4u,8u,kind == 6u);
        auto bottom = face >= sides;
        auto arc = turn/float(sides);
        auto mid = arc*float(face % sides);
        auto a = mid+(u-0.5f)*arc;
        auto xz = float2(sin(a),cos(a))*(0.81f*h/cos(arc*0.5f));
        if (bottom) { return Geometry{float3(xz.x,0.8f,xz.y),float3(0.0f,1.0f,0.0f),0.5f+xz/1.62f}; }
        auto n = normalize(float3(sin(mid),-0.45f,cos(mid)));
        return Geometry{float3(xz.x,h*1.8f-1.0f,xz.y),n,float2(0.5f+a/turn,h)};
      }
      auto cols = select(32u,40u,kind == 11u);
      auto longitude = (float(face % cols)+u)/float(cols);
      auto a = (longitude-0.5f)*turn;
      auto ring = float3(sin(a),0.0f,cos(a));
      auto row = face / cols;
      if (kind == 11u) {
        if (row == 0u) { return Geometry{ring+float3(0.0f,2.0f*h-1.0f,0.0f),ring,float2(longitude,h)}; }
        auto axis = float3(0.0f,select(-1.0f,1.0f,row == 2u),0.0f);
        return Geometry{axis+ring*h,axis,0.5f+ring.xz*h*0.5f};
      }
      auto latitude = (float(row)+h)/16.0f;
      auto angle = (latitude-0.5f)*turn*select(1.0f,0.5f,kind == 4u);
      auto n = ring*cos(angle)+float3(0.0f,sin(angle),0.0f);
      auto pos = select(ring*0.71f+n*0.29f,n,kind == 4u);
      return Geometry{pos,n,float2(longitude,latitude)};
    }
struct MeshOut {
    float4 clip [[position]];
    uint base [[flat]];
    float2 uv;
    float3 world;
    float3 normal;
};
float3 rotateMesh(float3 v,device const uint *s) {
    float x = v.x*as_type<float>(s[7])+v.z*as_type<float>(s[6]);
    float z = v.z*as_type<float>(s[7])-v.x*as_type<float>(s[6]);
    return float3(x,v.y*as_type<float>(s[5])+z*as_type<float>(s[4]),z*as_type<float>(s[5])-v.y*as_type<float>(s[4]));
}
vertex MeshOut meshVS(uint v [[vertex_id]], uint i [[instance_id]], device const uint *words [[buffer(0)]] HEME_NAV_ARG) {
    uint b = 4+i*12;
    device const uint *s = words+b;
    auto geo = geometry(s[10],v);
    auto local = geo.p;
    device const uint *p = words;
    if (s[11]&0x40000000u) {
        uint table = words[5+12*words[3]+i];
        p = words+table+1+3*words[table];
        HEME_MESH_CALLS;
    }
    float3 world = center3(words,b)+rotateMesh(local,s)*param(words,b+3);
    float2 halfSize = float2(words[0],words[1])*0.5f;
    float3 eye = float3(halfSize,1e30f);
    float focal = 0,zoom = 1;
    if (words[14]==10u) {
        eye = center3(words,4);
        focal = param(words,7);
        zoom = param(words,8);
    }
    float3 view = world;
    HEME_NAV(
        float3 pivot = float3(nav[3],nav[4],nav[5]);
        float3 d = world-pivot;
        d.xz = d.xz*nav[6]+float2(d.z,-d.x)*nav[7];
        d.yz = d.yz*nav[8]+float2(-d.z,d.y)*nav[9];
        view = pivot+d;
    )
    float delta = eye.z-view.z;
    float2 screen = (view.xy-eye.xy)*float2(1,-1)/halfSize;
    float4 clip = float4(screen*zoom,0.5f-atan(view.z/4096.0f)/3.14159265f,1);
    if (focal>0) clip = float4(screen*focal,delta-0.1f,delta);
    else if (delta<0) clip.z = -1;
    if (s[11]&0x40000000u) { HEME_PROJECT_CALLS; }
    HEME_NAV(clip.xy = clip.xy*nav[2] + float2(nav[0],-nav[1])*clip.w/halfSize;)
    return MeshOut{clip,b,geo.uv,world,rotateMesh(geo.n,s)};
}
struct PickOut { float4 color [[color(0)]]; float4 point [[color(1)]]; ushort4 detail [[color(2)]]; };
float4 shadeMesh(MeshOut in,device const uint *words,device const uint *texels,texture2d<float,access::read> previous,thread float3 &n) {
    uint b = in.base;
    float3 plane = cross(dfdx(in.world),dfdy(in.world));
    n = normalize(in.normal);
    if ((words[b+11]&0x40000000u) && dot(plane,plane)>0.00000001f) n = normalize(plane);
    float3 rgb = float3(0.15f);
    bool lit = false;
    for (uint j=4; j<4+12*words[3]; j+=12) {
        if (words[j+10]<4) break;
        if (words[j+10]!=9) continue;
        lit = true;
        float3 delta = center3(words,j)-in.world;
        float dist = max(dot(delta,delta),0.001f);
        float power = max(dot(n,delta)/sqrt(dist),0.0f)*param(words,j+3)/(1.0f+dist/250000.0f);
        rgb += power*unpack_unorm4x8_to_float(words[j+9]).rgb;
    }
    if (!lit) rgb += 0.85f*max(dot(n,normalize(float3(-0.5f,-0.7f,1))),0.0f);
    float4 color = float4(min(rgb,float3(1)),1);
    uint image = samplerImage(words,b,0);
    if (image) {
        uint2 size = uint2(words[image],words[image+1]);
        uint2 xy = min(uint2(saturate(in.uv)*float2(size)),size-1u);
        color *= unpack_unorm4x8_to_float(texels[words[image+2]+xy.y*size.x+xy.x]);
    }
    float4 shaded = paint(color,words,b,words[b+8]&255u,in.uv,texels,previous);
    if (shaded.a<=0.0f) discard_fragment();
    return shaded;
}
fragment float4 meshFS(MeshOut in [[stage_in]],device const uint *words [[buffer(0)]],
    device const uint *texels [[buffer(1)]],texture2d<float,access::read> previous [[texture(0)]]) {
    float3 n;
    return shadeMesh(in,words,texels,previous,n);
}
fragment PickOut pickFS(MeshOut in [[stage_in]],device const uint *words [[buffer(0)]],
    device const uint *texels [[buffer(1)]],texture2d<float,access::read> previous [[texture(0)]]) {
    float3 n;
    float4 color = shadeMesh(in,words,texels,previous,n);
    float id = float(words[in.base+8] >> 8);
    return PickOut{color,float4(in.world,n.z<0 ? -id : id),ushort4(round(saturate(float4(n.xy*0.5f+0.5f,in.uv))*65535.0f))};
}
float2 deformVertex(float2 position, float2 corner, device const uint *p) {
    HEME_VERTEX_CALLS;
    return position;
}
struct Vertex { float4 position [[position]]; uint index [[flat]]; float2 local; };
vertex Vertex sprite_vertex(uint v [[vertex_id]], uint i [[instance_id]],
                            device const uint *words [[buffer(0)]] HEME_NAV_ARG) {
    device const uint *s = words + 4 + i*12;
    float2 origin = float2(as_type<float>(s[0]), as_type<float>(s[1]));
    float2 extent = float2(s[7], s[8]) * as_type<float>(s[2]);
    float2 corner = float2(v & 1, v >> 1);
    float2 position = origin + corner*extent;
    if (s[4] && (s[11]&0x40000000u)) {
        uint table = words[5+12*words[3]+i];
        position = deformVertex(position,corner,words+table+1+3*words[table]);
    }
    float2 size = float2(words[0],words[1]);
    HEME_NAV(position = (position-size*0.5f)*nav[2]+size*0.5f+float2(nav[0],nav[1]);)
    float2 p = position / size;
    return Vertex{float4(p.x*2-1, 1-p.y*2, 0, 1), i,corner};
}
fragment float4 sprite_fragment(Vertex in [[stage_in]], device const uint *words [[buffer(0)]],
                                device const uint *texels [[buffer(1)]], texture2d<float,access::read> previous [[texture(0)]], constant float &scale [[buffer(2)]]) {
    device const uint *s = words + 4 + in.index*12;
    float2 origin = float2(as_type<float>(s[0]), as_type<float>(s[1]));
    float2 pixel = in.position.xy / scale;
    if (s[4]==0) {
        uint2 xy = uint2(pixel);
        float4 c;
        if (s[3] == 2 && (in.index == 0 || s[-8] != 0 || s[-2] >= 4)) {
            xy *= 2;
            c = (previous.read(xy)+previous.read(xy+uint2(1,0))+previous.read(xy+uint2(0,1))+previous.read(xy+uint2(1,1)))*0.25f;
        } else c = previous.read(xy);
        return paint(straight(c),words,4+in.index*12,s[10],in.local,texels,previous);
    }
    float2 uv = floor(in.local*float2(s[7],s[8]));
    if (any(uv < 0.0) || any(uv >= float2(s[7],s[8]))) discard_fragment();
    if (s[11]&0x20000000u) {
        device const uint *meta = words + words[5+12*words[3]+in.index]-8;
        float2 span = float2(meta[0],meta[1]);
        float2 tile = float2(as_type<float>(meta[2]),as_type<float>(meta[3]));
        float2 local = (s[11]&0x40000000u) ? in.local*float2(s[7],s[8]) : uv+0.5f;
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
    return paint(color,words,4+in.index*12,s[10],in.local,texels,previous);
}
)
