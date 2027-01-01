#import "../native/metal.h"
extern uint64_t heme_metal_font(const uint8_t *,uint64_t,uint32_t *,uint64_t);
extern uint64_t heme_metal_shape(const uint32_t *,uint64_t,const uint8_t *,uint64_t,uint32_t,uint32_t *,uint64_t);
int main(int argc,char **argv) { @autoreleasepool {
    static uint32_t atlas[4194306];
    for (int i=1;i<argc;i++) {
        if (!heme_metal_font((const uint8_t *)argv[i],strlen(argv[i]),atlas,4194306)) return 1;
        const char *text="Ελληνικά — مرحبا — é";
        uint64_t n=2+(atlas[1]+3)/4;
        uint32_t mask[65536]={0};
        uint64_t dims=heme_metal_shape(atlas,n,(const uint8_t *)text,strlen(text),32,mask,65536);
        int ink=0;
        for (int j=0;j<65536;j++) ink+=mask[j]!=0;
        if (!dims || !ink) return 2;
        if (heme_metal_shape(atlas,n-1,(const uint8_t *)text,strlen(text),32,mask,65536)) return 4;
        if (heme_metal_shape(atlas,n,(const uint8_t *)text,strlen(text),32,mask,1)) return 5;
        atlas[7]=0xffffffff;
        if (heme_metal_shape(atlas,n,(const uint8_t *)text,strlen(text),32,mask,65536)) return 6;
    }
    HemeMetal *metal=[HemeMetal new];
    uint32_t pixels[]={0,0};
    uint32_t words[]={1,1,0xff000000,1,
        0,0,0x3f800000,1,1,0,0,1,1,0xffffffff,0,1279,
        1,4,1,1,0xff0000ff,0,16,0x48455254};
    id<MTLTexture> target=[metal texture:1 height:1];
    if (![metal upload:pixels count:2] || ![metal draw:words length:24 target:target drawable:nil]) return 3;
    [target getBytes:pixels bytesPerRow:4 fromRegion:MTLRegionMake2D(0,0,1,1) mipmapLevel:0];
    NSLog(@"sample %x",pixels[0]);
    return pixels[0]!=0xffff0000;
} }
