#import <CoreText/CoreText.h>
#import <sys/stat.h>
#import <fcntl.h>
#import <unistd.h>

static uint32_t fontBE(const uint8_t *p) {
    return ((uint32_t)p[0]<<24)|((uint32_t)p[1]<<16)|(p[2]<<8)|p[3];
}
// Never register a project font with the system or resolve a project path.
static CGFontRef projectFace(const uint8_t *p,size_t n) {
    if (n<12 || n>16*1024*1024 || (fontBE(p)!=0x10000 && fontBE(p)!=0x4f54544f)) return NULL;
    size_t tables=p[4]*256+p[5];
    if (!tables || tables>4095 || tables>(n-12)/16) return NULL;
    for (size_t i=0;i<tables;i++) {
        const uint8_t *entry=p+12+i*16;
        size_t offset=fontBE(entry+8), length=fontBE(entry+12);
        if (offset<12+16*tables || offset>n || length>n-offset) return NULL;
    }
    NSData *bytes=[NSData dataWithBytes:p length:n];
    CGDataProviderRef data=CGDataProviderCreateWithCFData((__bridge CFDataRef)bytes);
    if (!data) return NULL;
    CGFontRef font=CGFontCreateWithDataProvider(data);
    CGDataProviderRelease(data);
    return font;
}

uint64_t heme_metal_font(const uint8_t *path,uint64_t length,uint32_t *out,uint64_t count) {
    @autoreleasepool {
        if (!length || length>4096 || memchr(path,0,length) || count<5) return 0;
        NSString *name=[[NSString alloc] initWithBytes:path length:length encoding:NSUTF8StringEncoding];
        if (!name.length) return 0;
        int fd=open(name.fileSystemRepresentation,O_RDONLY|O_CLOEXEC|O_NONBLOCK|O_NOFOLLOW);
        if (fd<0) return 0;
        struct stat st;
        if (fstat(fd,&st) || !S_ISREG(st.st_mode) || st.st_size<12 || st.st_size>16*1024*1024 ||
            ((uint64_t)st.st_size+3)/4>count-2) { close(fd); return 0; }
        size_t n=st.st_size;
        out[2+(n-1)/4]=0;
        ssize_t got=read(fd,out+2,n);
        close(fd);
        if (got!=(ssize_t)n) return 0;
        CGFontRef face=projectFace((const uint8_t *)(out+2),n);
        if (!face) return 0;
        CGFontRelease(face);
        out[0]=0x48454632; out[1]=(uint32_t)n;
        return 1;
    }
}

// Query dimensions with an empty destination, then request packed alpha.
uint64_t heme_metal_shape(const uint32_t *source,uint64_t words,const uint8_t *text,uint64_t length,
                          uint32_t px,uint32_t *out,uint64_t count) {
    @autoreleasepool {
        if (words<5 || words>4194306 || source[0]!=0x48454632 || source[1]>(words-2)*4 ||
            !length || length>4096 || !px || px>256) return 0;
        NSString *s=[[NSString alloc] initWithBytes:text length:length encoding:NSUTF8StringEncoding];
        if (!s.length) return 0;
        CGFontRef graphics=projectFace((const uint8_t *)(source+2),source[1]);
        if (!graphics) return 0;
        CTFontRef face=CTFontCreateWithGraphicsFont(graphics,px,NULL,NULL);
        CGFontRelease(graphics);
        if (!face) return 0;
        NSDictionary *attributes=@{(__bridge NSString *)kCTFontAttributeName:(__bridge id)face,
            (__bridge NSString *)kCTForegroundColorFromContextAttributeName:@YES};
        CFRelease(face);
        NSAttributedString *run=[[NSAttributedString alloc] initWithString:s attributes:attributes];
        CTLineRef line=CTLineCreateWithAttributedString((__bridge CFAttributedStringRef)run);
        if (!line) return 0;
        double advance=CTLineGetTypographicBounds(line,NULL,NULL,NULL);
        if (!isfinite(advance) || advance<0 || advance>32768) { CFRelease(line); return 0; }
        size_t pad=(px+3)/4,w=ceil(advance)+2*pad,h=px+2*pad;
        if (w>32768 || w*h>4194304 || (count && count<(w*h+3)/4)) { CFRelease(line); return 0; }
        if (count) {
            CGColorSpaceRef gray=CGColorSpaceCreateDeviceGray();
            CGContextRef ctx=CGBitmapContextCreate(out,w,h,8,w,gray,kCGImageAlphaNone);
            CGColorSpaceRelease(gray);
            if (!ctx) { CFRelease(line); return 0; }
            memset(out,0,w*h);
            CGContextSetGrayFillColor(ctx,1,1);
            CGContextSetShouldSmoothFonts(ctx,false);
            CGContextSetTextPosition(ctx,pad,h-px);
            CTLineDraw(line,ctx);
            CGContextRelease(ctx);
        }
        CFRelease(line);
        return ((uint64_t)h<<32)|w;
    }
}
