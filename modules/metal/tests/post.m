#import "../native/metal.h"

// Run beside libheme_naga.dylib. Render red and green, resolve 4x SSAA,
// mirror the previous image via WGSL, then invert it. Read back BGRA.
int main(void) { @autoreleasepool {
    HemeMetal *metal = [HemeMetal new];
    if (!metal) return 1;
    const char *code = "fn shade(color: vec4f, uv: vec2f) -> vec4f { return sampleSlot(0u,vec2f(1.0-uv.x,uv.y)); }";
    uint32_t pixels[] = {0xff0000ff,0xff00ff00};
    uint32_t words[256] = {
        2,1,0xff000000,4,
        0,0,0x3f800000,0,2,0,0,2,1,0xffffffff,0,1279,
        0,0,0x3f800000,2,0,0,0,2,1,0xffffffff,0,1279,
        0,0,0x3f800000,2,0,0,0,2,1,0xffffffff,0,0xc00004ff,
        0,0,0x3f800000,2,0,0,0,2,1,0xffffffff,2,1279,
        0,0,0,57,0, 0,4,0,0
    };
    words[60] = (uint32_t)strlen(code);
    words[52] = 61 + words[60];
    for (unsigned i=0; i<words[60]; i++) words[61+i] = code[i];
    id<MTLTexture> target = [metal texture:2 height:1];
    if (![metal upload:pixels count:2] || ![metal draw:words length:words[52] target:target drawable:nil]) return 2;
    [target getBytes:pixels bytesPerRow:8 fromRegion:MTLRegionMake2D(0,0,2,1) mipmapLevel:0];
    NSLog(@"%@ %x %x", metal.device.name, pixels[0], pixels[1]);
    return !(pixels[0] == 0xffff00ff && pixels[1] == 0xff00ffff);
} }
