#import "../native/metal.h"

extern uint64_t heme_metal_open(void);
extern void heme_metal_close(uint64_t);
extern void heme_metal_navigation(uint64_t,const float *,uint64_t);
extern uint64_t heme_metal_render(uint64_t,const uint32_t *,uint64_t,const uint32_t *,uint64_t);
extern uint64_t heme_metal_pick(uint64_t,double,double,float *,uint64_t);

// Run beside libheme_naga.dylib. A vertex hook moves the front cube over
// the rear one. Its transparent upper half must expose the rear cube's ID.
int main(void) { @autoreleasepool {
    HemeMetal *metal = [HemeMetal new];
    const char *code =
        "fn meshVertex(p: vec3f,n: vec3f,uv: vec2f) -> vec3f { return p+vec3f(2.0,0.0,0.0); }\n"
        "fn shade(color: vec4f,uv: vec2f) -> vec4f { return vec4f(color.rgb,step(0.5,uv.y)); }";
    uint32_t words[512] = {
        64,32,0xff000000,2,
        0x41400000,0x41800000,0,0x41200000,0,0x3f800000,0,0x3f800000,7<<8,0xffffffff,5,0xc00004ff,
        0x42000000,0x41800000,0xc1a00000,0x41200000,0,0x3f800000,0,0x3f800000,9<<8,0xffffffff,5,1279,
        0,31,0, 0,4,0,0
    };
    words[34]=(uint32_t)strlen(code);
    for (unsigned i=0;i<words[34];i++) words[35+i]=code[i];
    words[28]=35+words[34];
    id<MTLTexture> target=[metal texture:64 height:32];
    if (![metal draw:words length:words[28] target:target drawable:nil]) return 1;
    float pixel[8];
    if (![metal pickX:12 y:16 result:pixel] || pixel[3]!=0) return 2;
    if (![metal pickX:36 y:16 result:pixel] || fabsf(pixel[3])!=7 || pixel[6]<=0.5f || fabsf(pixel[2]-7)>0.01f) return 3;
    if (![metal pickX:28 y:12 result:pixel] || fabsf(pixel[3])!=9) return 4;

    uint64_t preview = heme_metal_open();
    float camera[] = {18,4,1.5,32,16,0,1,0,1,0};
    heme_metal_navigation(preview,camera,10);
    if (!heme_metal_render(preview,words,words[28],NULL,0)) return 5;
    if (!heme_metal_pick(preview,36,16,pixel,8) || pixel[3]!=0) return 6;
    if (!heme_metal_pick(preview,56,20,pixel,8) || fabsf(pixel[3])!=7 || fabsf(pixel[2]-7)>0.01f) return 7;
    // Orbit 90 degrees. Rear cube now appears to the left of the pivot.
    float orbit[] = {0,0,1,32,16,0,0,1,1,0};
    heme_metal_navigation(preview,orbit,10);
    if (!heme_metal_render(preview,words,words[28],NULL,0)) return 8;
    if (!heme_metal_pick(preview,12,16,pixel,8) || fabsf(pixel[3])!=9) return 9;
    heme_metal_navigation(preview,NULL,0);
    if (!heme_metal_render(preview,words,words[28],NULL,0)) return 10;
    if (!heme_metal_pick(preview,36,16,pixel,8) || fabsf(pixel[3])!=7) return 11;

    // A white 1x1 render texture feeds a 4x4 sprite followed by a post pass.
    // Only the sprite should move. The post pass must cover the whole frame.
    uint32_t sprite[] = {
        64,32,0xff000000,2,
        0x42000000,0x41800000,0x40800000,0,1,0,0,1,1,0xffffffff,0,0,
        0,0,0x3f800000,1,0,0,0,64,32,0xffffffff,0,0,
        0,16,1,1,0,1,
        0,0,0x3f800000,1,1,0,0,1,1,0xffffffff,0,0,
        28,0x48455254
    };
    uint32_t atlas[] = {0,0xffffffff};
    heme_metal_navigation(preview,camera,10);
    uint64_t image = heme_metal_render(preview,sprite,sizeof(sprite)/4,atlas,2);
    if (!image) return 12;
    id<MTLTexture> output = (__bridge id<MTLTexture>)(void *)(uintptr_t)image;
    uint32_t row[64];
    [output getBytes:row bytesPerRow:sizeof(row) fromRegion:MTLRegionMake2D(0,21,64,1) mipmapLevel:0];
    for (int x=0;x<64;x++) if (row[x] != (x>=50 && x<56 ? 0xffffffff : 0xff000000)) return 13;
    heme_metal_close(preview);
    return 0;
} }
