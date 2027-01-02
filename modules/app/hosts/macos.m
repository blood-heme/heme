#import "../../../tools/editor/native/tone.h"
#import <Cocoa/Cocoa.h>
#import <QuartzCore/QuartzCore.h>
#include "heme.h"
#import "../../metal/native/metal.h"
#include <mach-o/dyld.h>

uint64_t heme_host_alloc(uint64_t bytes) { return (uintptr_t)malloc(bytes); }
void heme_host_free(uint64_t address) { free((void *)(uintptr_t)address); }

#ifndef HEME_WINDOW_TITLE
#define HEME_WINDOW_TITLE @"HEME — Display Sprite (⌘P: pause · ⌘R: restart)"
#endif

static size_t Width = 640, Height = 400;
static bool SmokeWindow;
static bool SmokeEngine;
static int SmokeResult;
static BOOL prefer_metal(void) {
    const char *name = getenv("HEME_RENDERER");
    return !name || strcmp(name, "cpu") != 0;
}

static void check_blood(void) {
    if (blood_last_trap_code()) {
        fprintf(stderr, "Blood trap: %s\n", blood_last_trap_msg());
        exit(1);
    }
}

static uint32_t *load_sprite(uint64_t state, size_t *count) {
    uint32_t length = 0;
    _NSGetExecutablePath(NULL, &length);
    char *executable = malloc(length);
    if (!executable || _NSGetExecutablePath(executable, &length)) exit(1);
    NSString *folder = [[NSString stringWithUTF8String:executable] stringByDeletingLastPathComponent];
    free(executable);
    uint8_t assetPath[256];
    uint32_t pathLength = heme_asset_path(state, assetPath, sizeof(assetPath));
    check_blood();
    NSString *relative = [[NSString alloc] initWithBytes:assetPath length:pathLength encoding:NSUTF8StringEncoding];
    NSString *path = [folder stringByAppendingPathComponent:relative];
    NSData *png = [NSData dataWithContentsOfFile:path];
    if (!png) { fprintf(stderr, "Cannot load PNG: %s\n", path.UTF8String); exit(1); }
    *count = (size_t)heme_image_size(png.bytes, png.length);
    check_blood();
    uint32_t *pixels = calloc(*count, sizeof(uint32_t));
    if (!*count || !pixels || !heme_load_sprite(state, png.bytes, png.length, pixels, *count)) {
        fprintf(stderr, "Cannot decode PNG: %s\n", path.UTF8String);
        exit(1);
    }
    check_blood();
    return pixels;
}

// heme_record returns 0 for idle, 1 for ready, or the required word count.
static uint32_t record_frame(uint64_t state, double delta, uint32_t **commands, size_t *capacity) {
    for (;;) {
        uint32_t status = heme_record(state, delta, *commands, *capacity);
        if (status < 2) return status;
        if (status <= *capacity) return 0;
        uint32_t *larger = realloc(*commands, (size_t)status * sizeof(uint32_t));
        if (!larger) { NSLog(@"HEME cannot allocate draw buffer"); return 0; }
        *commands = larger;
        *capacity = status;
    }
}
static int smoke_engine(uint64_t address) {
    Width = heme_window_width(address);
    Height = heme_window_height(address);
    uint32_t *pixels = calloc(Width * Height, sizeof(uint32_t));
    size_t texelCount = 0;
    if (!pixels) return 1;
    uint32_t *texels = load_sprite(address, &texelCount);
    for (size_t i = 0; i < 120; i++) {
        heme_frame(address, 1.0 / 60.0, texels, texelCount, pixels, Width * Height);
        check_blood();
    }
    size_t colored = 0;
    uint32_t hash = 2166136261u;
    for (size_t i = 0; i < Width * Height; i++) {
        if (pixels[i] != 0xff1e1412u) colored++;
        hash = (hash ^ pixels[i]) * 16777619u;
    }
    uint64_t frames = heme_frame_count(address);
    check_blood();
    heme_pause(address, 1);
    check_blood();
    uint32_t paused = heme_frame(address, 1.0, texels, texelCount, pixels, Width * Height);
    check_blood();
    int passed = frames == 120 && colored > 1000 && paused == 0;
    printf("Native PNG smoke %s: %llu frames, %zu sprite pixels, hash %08x\n",
        passed ? "passed" : "FAILED", (unsigned long long)frames, colored, hash);
    if (prefer_metal()) {
        HemeMetal *metal = [HemeMetal new];
        if (metal) {
            size_t capacity = heme_draw_capacity();
            uint32_t *words = NULL;
            heme_dispose(address);
            heme_init(address);
            free(texels);
            texels = load_sprite(address, &texelCount);
            if (![metal upload:texels count:texelCount]) return 1;
            words = calloc(capacity, sizeof(uint32_t));
            if (!words) return 1;
            for (size_t i = 0; i < 120; i++) record_frame(address, 1.0/60.0, &words, &capacity);
            check_blood();
            id<MTLTexture> target = [metal texture:Width height:Height];
            BOOL ok = [metal draw:words length:capacity target:target drawable:nil];
            free(words);
            if (!ok) return 1;
            [target getBytes:pixels bytesPerRow:Width*4 fromRegion:MTLRegionMake2D(0,0,Width,Height) mipmapLevel:0];
            uint32_t gpuHash = 2166136261u;
            for (size_t i = 0; i < Width*Height; i++) {
                uint32_t p = pixels[i];
                uint32_t rgba = (p&0xff00ff00) | ((p&255)<<16) | ((p>>16)&255);
                gpuHash = (gpuHash ^ rgba)*16777619u;
            }
            printf("Metal hash %08x (CPU %08x)\n", gpuHash, hash);
            if (gpuHash != hash) passed = 0;
        }
    }
    free(texels);
    free(pixels);
    return passed ? 0 : 1; }

static uint32_t *Atlas;
static size_t AtlasCount;
static BOOL Quit, Restart, Paused;
static double Last;
static unsigned Ticks, Presentations;
static NSMutableDictionary<NSNumber *,NSWindow *> *Windows;
@interface SpriteView : NSView <NSWindowDelegate> {
@public
    float pick[8];
    BOOL hasPick, tracking;
    double metrics[5], started, gpuTotal, lastFrame;
    NSUInteger frames, samples;
    double renderScale;
}
@property(nonatomic) NSInteger full;
@property(nonatomic,strong) NSMutableArray<NSNumber *> *keys;
@property(nonatomic,strong) NSMutableSet<NSNumber *> *held;
@property(nonatomic,strong) NSMutableArray<NSEvent *> *buttons;
@property(nonatomic) BOOL pressed;
@property(nonatomic) BOOL switching, sampled;
@property(nonatomic) size_t stageWidth, stageHeight;
@property(nonatomic, strong) HemeMetal *renderer;
@property(nonatomic, strong) CAMetalLayer *surface;
@property(nonatomic) uint32_t *pixels;
@end
@implementation SpriteView
- (instancetype)initWithFrame:(NSRect)frame {
    self = [super initWithFrame:frame];
    if (!self) return nil;
    _full = -1;
    _keys = [NSMutableArray array];
    _held = [NSMutableSet set];
    _buttons = [NSMutableArray array];
    _stageWidth = frame.size.width;
    _stageHeight = frame.size.height;
    _pixels = calloc(_stageWidth*_stageHeight,4);
    if (!_pixels) exit(1);
    if (prefer_metal()) _renderer = [HemeMetal new];
    if (_renderer && [_renderer upload:Atlas count:AtlasCount]) {
        _surface = [CAMetalLayer layer];
        _surface.device = _renderer.device;
        _surface.pixelFormat = MTLPixelFormatBGRA8Unorm;
        _surface.magnificationFilter = kCAFilterNearest;
        _surface.drawableSize = CGSizeMake(_stageWidth, _stageHeight);
        _surface.frame = self.bounds;
        _surface.autoresizingMask = 0;
        self.wantsLayer = YES;
        self.layer.backgroundColor = NSColor.blackColor.CGColor;
        [self.layer addSublayer:_surface];

    } else { _renderer = nil; }
    return self;
}
- (NSRect)stageRect {
    NSRect bounds = self.bounds;
    if (!_stageWidth || !_stageHeight) return NSZeroRect;
    CGFloat scale = MIN(NSWidth(bounds)/_stageWidth, NSHeight(bounds)/_stageHeight);
    CGFloat w = _stageWidth*scale, h = _stageHeight*scale;
    return NSMakeRect(NSMidX(bounds)-w/2, NSMidY(bounds)-h/2, w, h);
}
- (void)recordFrame:(double)gpu {
    @synchronized(self) {
        if (!tracking) return;
        double now=CACurrentMediaTime();
        if (!started || now-lastFrame>1.5) {
            started=lastFrame=now; frames=samples=0; gpuTotal=0;
            return;
        }
        lastFrame=now;
        frames++;
        if (gpu>0) { gpuTotal+=gpu; samples++; }
        if (now-started<1) return;
        metrics[0]=frames/(now-started);
        metrics[1]=1000/metrics[0];
        metrics[2]=samples ? gpuTotal/samples : 0;
        started=now; frames=samples=0; gpuTotal=0;
    }
}
- (void)updateRaster {
    CGSize size=CGSizeMake(_stageWidth,_stageHeight);
    if (_renderer && renderScale>0 && self.window && !NSIsEmptyRect(self.stageRect)) {
        NSRect physical=[self convertRectToBacking:self.stageRect];
        double ratio=MIN(physical.size.width/_stageWidth,physical.size.height/_stageHeight)*renderScale;
        ratio=MIN(ratio,16384.0/MAX(_stageWidth,_stageHeight));
        size=CGSizeMake(MAX(1,round(_stageWidth*ratio)),MAX(1,round(_stageHeight*ratio)));
    }
    if (_surface && !CGSizeEqualToSize(_surface.drawableSize,size)) _surface.drawableSize=size;
    if (tracking && (metrics[3]!=size.width || metrics[4]!=size.height)) {
        @synchronized(self) {
            metrics[0]=metrics[1]=metrics[2]=started=0;
            metrics[3]=size.width; metrics[4]=size.height;
        }
    }
}
- (void)viewDidChangeBackingProperties { [super viewDidChangeBackingProperties]; [self updateRaster]; }
- (void)setFrameSize:(NSSize)size {
    [super setFrameSize:size];
    if (_surface) {
        [CATransaction begin];
        [CATransaction setDisableActions:YES];
        _surface.frame = self.stageRect;
        [self updateRaster];
        [CATransaction commit];
    } else { self.needsDisplay = YES; }
}
- (NSPoint)stagePoint:(NSPoint)p {
    NSRect rect = self.stageRect;
    if (NSIsEmptyRect(rect)) return NSZeroPoint;
    return NSMakePoint(MAX(0,MIN(1,(p.x-NSMinX(rect))/NSWidth(rect)))*_stageWidth,
                       MAX(0,MIN(1,(NSMaxY(rect)-p.y)/NSHeight(rect)))*_stageHeight);
}
- (void)dealloc { free(_pixels); }
- (BOOL)acceptsFirstResponder { return YES; }
- (void)drawRect:(NSRect)rect {
    (void)rect;
    if (_renderer) return;
    // Use a fresh image each draw; NSBitmapImageRep can cache the first buffer.
    CGColorSpaceRef colorSpace = CGColorSpaceCreateDeviceRGB();
    CGDataProviderRef provider = CGDataProviderCreateWithData(NULL, self.pixels, _stageWidth * _stageHeight * 4, NULL);
    CGImageRef image = CGImageCreate(_stageWidth, _stageHeight, 8, 32, _stageWidth * 4, colorSpace,
        kCGBitmapByteOrder32Big | kCGImageAlphaLast, provider, NULL, false, kCGRenderingIntentDefault);
    CGContextRef context = NSGraphicsContext.currentContext.CGContext;
    CGContextSetInterpolationQuality(context, kCGInterpolationNone);
    CGContextSetRGBFillColor(context,0,0,0,1);
    CGContextFillRect(context,self.bounds);
    CGContextDrawImage(context,self.stageRect,image);
    CGImageRelease(image);
    CGDataProviderRelease(provider);
    CGColorSpaceRelease(colorSpace);
}

- (void)windowWillClose:(NSNotification *)event {
    for (NSWindow *other in Windows.allValues) {
        if (other != event.object && (other.visible || other.miniaturized)) return;
    }
    Quit = YES;
}
- (void)windowDidEnterFullScreen:(NSNotification *)event { _switching = NO; _full = 1; }
- (void)windowDidExitFullScreen:(NSNotification *)event { _switching = NO; _full = 0; }
- (void)mouseDown:(NSEvent *)event { if (!Paused && NSPointInRect([self convertPoint:event.locationInWindow fromView:nil],self.stageRect)) [_buttons addObject:event]; }
- (void)mouseUp:(NSEvent *)event { [_buttons addObject:event]; }
- (void)windowDidResignKey:(NSNotification *)notification {
    [_buttons removeAllObjects];
    [_keys removeAllObjects];
    [_held removeAllObjects];
    _pressed = NO;
}
- (void)keyDown:(NSEvent *)event {
    if (Paused || event.isARepeat || (event.modifierFlags & (NSEventModifierFlagCommand | NSEventModifierFlagControl | NSEventModifierFlagOption))) return;
    NSString *key = event.charactersIgnoringModifiers.lowercaseString;
    if (key.length) {
        [_keys addObject:@([key characterAtIndex:0])];
        [_held addObject:@([key characterAtIndex:0])];
    }
}
- (void)keyUp:(NSEvent *)event {
    NSString *key = event.charactersIgnoringModifiers.lowercaseString;
    if (key.length) [_held removeObject:@([key characterAtIndex:0])];
}
@end


@interface AppDelegate : NSObject <NSApplicationDelegate>
@end
@implementation AppDelegate
- (void)togglePause:(id)sender { Paused = !Paused; heme_effect(NULL,0); heme_voice(UINT64_MAX,0,0); }
- (void)restartScene:(id)sender { Restart = YES; }
- (NSApplicationTerminateReply)applicationShouldTerminate:(NSApplication *)sender {
    Quit = YES;
    return NSTerminateCancel;
}
@end

void heme_host_run(uint64_t address) { (void)address; }
void heme_sound(uint32_t index,double hz,double gain,const float *pcm,uint64_t length) {
    @autoreleasepool {
        if (length) { heme_effect(pcm,length); return; }
        if (hz < 0) heme_voice(UINT64_MAX,0,0);
        else if (hz > 0) heme_voice(index,hz,gain);
    }
}

uint32_t heme_surface(uint32_t i,uint32_t w,uint32_t h,uint32_t fullscreen,double scale,uint32_t track) {
    @autoreleasepool {
        NSWindow *window = Windows[@(i)];
        SpriteView *view = (SpriteView *)window.contentView;
        if (!w || !h) {
            window.delegate = nil;
            [window close];
            [Windows removeObjectForKey:@(i)];
            return 0;
        }
        if (!window) {
            window = [[NSWindow alloc] initWithContentRect:NSMakeRect(120+i*32,180+i*32,w,h)
                styleMask:NSWindowStyleMaskTitled|NSWindowStyleMaskClosable|NSWindowStyleMaskResizable|NSWindowStyleMaskMiniaturizable
                backing:NSBackingStoreBuffered defer:NO];
            window.releasedWhenClosed = NO;
            window.title = HEME_WINDOW_TITLE;
            Windows[@(i)] = window;
            [window makeKeyAndOrderFront:nil];
            [NSApp activateIgnoringOtherApps:YES];
        }
        if (!view || view.stageWidth != w || view.stageHeight != h) {
            view = [[SpriteView alloc] initWithFrame:NSMakeRect(0,0,w,h)];
            window.contentView = view;
            window.delegate = view;
            [window makeFirstResponder:view];
        }
        if (view->tracking != !!track || view->renderScale!=scale) {
            @synchronized(view) {
                view->tracking=!!track;
                view->renderScale=scale;
                view->started=0;
                memset(view->metrics,0,sizeof(view->metrics));
            }
            view.renderer.completed=nil;
            if (track) {
                __weak SpriteView *weakView=view;
                view.renderer.completed=^(double gpu){ [weakView recordFrame:gpu]; };
            }
            [view updateRaster];
        }
        if (view.full < 0 && !view.switching && !!fullscreen != !!(window.styleMask & NSWindowStyleMaskFullScreen)) {
            view.switching = YES;
            [window toggleFullScreen:nil];
        }
        return view.renderer != nil;
    }
}

double heme_control(uint32_t i,uint32_t field) {
    @autoreleasepool {
        NSWindow *window = Windows[@(i)];
        SpriteView *view = (SpriteView *)window.contentView;
        if (field>=0x50000000 && field<0x50000005) {
            if (!view) return 0;
            @synchronized(view) { return view->metrics[field-0x50000000]; }
        }
        if (field == 4) { double full = view.full; view.full = -1; return full; }
        if (!window.isKeyWindow) return -1;
        if (field >= 0x40000000 && field <= 0x40000008) {
            if (field == 0x40000000) return view->hasPick;
            return view->pick[field-0x40000001];
        }
        if (field >= 5) return field == 5 ? view.held.count > 0 : [view.held containsObject:@(field-5)];
        // Consume one transition per simulation step, including fast down/up pairs.
        if (field == 3) {
            NSNumber *key = view.keys.firstObject;
            if (!key) return -1;
            [view.keys removeObjectAtIndex:0];
            return key.doubleValue;
        }
        NSEvent *edge = view.buttons.firstObject;
        if (field == 2) {
            if (edge) {
                view.pressed = edge.type == NSEventTypeLeftMouseDown;
                [view.buttons removeObjectAtIndex:0];
            }
            return view.pressed;
        }
        NSPoint p = [view convertPoint:edge ? edge.locationInWindow : window.mouseLocationOutsideOfEventStream fromView:nil];
        NSPoint point = [view stagePoint:p];
        if (!field) view->hasPick=[view.renderer pickX:point.x y:point.y result:view->pick];
        return field ? point.y : point.x;
    }
}

void heme_present(uint32_t i,const uint32_t *words,size_t count) {
    @autoreleasepool {
        SpriteView *view = (SpriteView *)Windows[@(i)].contentView;
        if (SmokeWindow && view) {
            Presentations++;
            if (Presentations == 3 || Presentations == 8) {
                [Windows[@(i)] setContentSize:Presentations == 3 ? NSMakeSize(720,360) : NSMakeSize(480,540)];
                NSRect rect = view.stageRect;
                NSPoint center = [view stagePoint:NSMakePoint(NSMidX(view.bounds),NSMidY(view.bounds))];
                if (NSIsEmptyRect(rect) || fabs(NSWidth(rect)*view.stageHeight-NSHeight(rect)*view.stageWidth)>0.01 ||
                    fabs(center.x-view.stageWidth*0.5)>0.01 || fabs(center.y-view.stageHeight*0.5)>0.01 ||
                    (view.renderer && !NSEqualRects(view.surface.frame,rect))) SmokeResult = 1;
            }
            if (Ticks == 30 && view.renderer) {
                id<MTLTexture> target = [view.renderer texture:view.stageWidth height:view.stageHeight];
                if (![view.renderer draw:words length:count target:target drawable:nil]) exit(1);
                [target getBytes:view.pixels bytesPerRow:view.stageWidth*4
                    fromRegion:MTLRegionMake2D(0,0,view.stageWidth,view.stageHeight) mipmapLevel:0];
                view.sampled = YES;
            }
        }
        if (view.renderer) {
            id<CAMetalDrawable> drawable = [view.surface nextDrawable];
            if (drawable && ![view.renderer draw:words length:count target:drawable.texture drawable:drawable]) {
                [view.surface removeFromSuperlayer];
                view.renderer = nil;
            }
        } else if (view && count == view.stageWidth*view.stageHeight) {
            memcpy(view.pixels,words,count*4);
            if (view->tracking) [view recordFrame:0];
            if (SmokeWindow) view.sampled = YES;
            view.needsDisplay = YES;
        }
    }
}

double heme_next_frame(void) {
    for (;;) @autoreleasepool {
        if (Quit || (SmokeWindow && Ticks >= 30)) return -1;
        if (Restart) return -2;
        double now = CACurrentMediaTime();
        double wait = Last+1.0/60-now;
        NSEvent *event = [NSApp nextEventMatchingMask:NSEventMaskAny
            untilDate:[NSDate dateWithTimeIntervalSinceNow:MAX(0,wait)] inMode:NSDefaultRunLoopMode dequeue:YES];
        if (event) [NSApp sendEvent:event];
        [NSApp updateWindows];
        if (wait > 0) continue;
        double delta = Last ? MIN(now-Last,0.25) : 1.0/60;
        Last = now;
        if (!Paused) { Ticks++; return delta; }
    }
}

int main(int argc,const char *argv[]) {
    @autoreleasepool {
        blood_thread_enter();
        SmokeEngine = argc > 1 && !strcmp(argv[1],"--smoke");
        SmokeWindow = argc > 1 && !strcmp(argv[1],"--smoke-window");
        void *state = calloc(1,heme_state_size());
        if (!state) return 1;
        uint64_t address = (uintptr_t)state;
        if (SmokeEngine) {
            heme_init(address);
            SmokeResult = smoke_engine(address);
            heme_dispose(address);
        } else {
            [NSApplication sharedApplication];
            [NSApp setActivationPolicy:NSApplicationActivationPolicyRegular];
            AppDelegate *delegate = [AppDelegate new];
            NSApp.delegate = delegate;
    NSMenu *menu = [NSMenu new];
    NSMenuItem *appItem = [NSMenuItem new];
    [menu addItem:appItem];
    NSMenu *appMenu = [NSMenu new];
    [appMenu addItemWithTitle:@"Pause / Resume" action:@selector(togglePause:) keyEquivalent:@"p"].target = delegate;
    [appMenu addItemWithTitle:@"Restart" action:@selector(restartScene:) keyEquivalent:@"r"].target = delegate;
    [appMenu addItemWithTitle:@"Quit HEME" action:@selector(terminate:) keyEquivalent:@"q"];
    appItem.submenu = appMenu;
    NSApp.mainMenu = menu;
            [NSApp finishLaunching];
            Windows = [NSMutableDictionary dictionary];
            do {
                Restart = Paused = NO;
                Last = 0;
                heme_prepare(address);
                Atlas = load_sprite(address,&AtlasCount);
                uint32_t result = heme_live(address,Atlas,AtlasCount);
                check_blood();
                if (SmokeWindow) {
                    for (NSWindow *window in Windows.allValues) {
                        SpriteView *view = (SpriteView *)window.contentView;
                        if (!view.sampled) SmokeResult = 1;
                        size_t colored = 0;
                        for (size_t p = 0; p < view.stageWidth*view.stageHeight; p++)
                            if (view.pixels[p] != view.pixels[0]) colored++;
                        if (view.stageWidth == 640 && view.stageHeight == 400 && AtlasCount > 1 && colored < 100) SmokeResult = 1;
                        printf("%zux%zu %s, %zu non-background pixels\n",view.stageWidth,view.stageHeight,
                            view.renderer ? "Metal" : "CPU",colored);
                    }
                    printf("Native window smoke %s: %u ticks, %u presentations, %lu windows\n",
                        SmokeResult ? "failed" : "passed",Ticks,Presentations,(unsigned long)Windows.count);
                }
                heme_dispose(address);
                free(Atlas);
                heme_effect(NULL,0);
                heme_voice(UINT64_MAX,0,0);
                for (NSWindow *window in Windows.allValues) { window.delegate = nil; [window close]; }
                [Windows removeAllObjects];
                if (!result) SmokeResult = 1;
            } while (Restart && !Quit);
            NSApp.delegate = nil;
        }
        free(state);
        blood_thread_leave();
        return SmokeResult;
    }
}
