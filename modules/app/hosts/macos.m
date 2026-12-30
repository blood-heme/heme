#import <Cocoa/Cocoa.h>
#import <QuartzCore/QuartzCore.h>
#include "heme.h"
#include <mach-o/dyld.h>

#ifndef HEME_WINDOW_TITLE
#define HEME_WINDOW_TITLE @"HEME — Display Sprite (Space: pause · R: restart)"
#endif

static size_t Width = 640, Height = 400;
static uint64_t ActiveState;
static bool HostRunning;
static bool SmokeWindow;
static bool SmokeEngine;
static int SmokeResult;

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

@interface SpriteView : NSView
@property(nonatomic) uint64_t state;
@property(nonatomic) uint32_t *pixels;
@property(nonatomic) uint32_t *texels;
@property(nonatomic) size_t texelCount;
@property(nonatomic) double previousTime;
@property(nonatomic) BOOL paused;
@property(nonatomic) BOOL smoke;
@property(nonatomic) size_t frames;
- (void)step:(NSTimer *)timer;
@end

@implementation SpriteView
- (instancetype)initWithFrame:(NSRect)frame {
    self = [super initWithFrame:frame];
    if (!self) return nil;
    _state = ActiveState;
    Width = heme_window_width(_state);
    Height = heme_window_height(_state);
    [self setFrameSize:NSMakeSize(Width, Height)];
    _pixels = calloc(Width * Height, sizeof(uint32_t));
    if (!_pixels) return nil;
    _texels = load_sprite(_state, &_texelCount);
    heme_frame(_state, 1.0 / 60.0, _texels, _texelCount, _pixels, Width * Height);
    check_blood();
    _previousTime = CACurrentMediaTime();
    return self;
}
- (void)dealloc {
    free(_pixels);
    free(_texels);
}
- (BOOL)acceptsFirstResponder { return YES; }
- (void)drawRect:(NSRect)rect {
    (void)rect;
    // Use a fresh image each draw; NSBitmapImageRep can cache the first buffer.
    CGColorSpaceRef colorSpace = CGColorSpaceCreateDeviceRGB();
    CGDataProviderRef provider = CGDataProviderCreateWithData(NULL, self.pixels, Width * Height * 4, NULL);
    CGImageRef image = CGImageCreate(Width, Height, 8, 32, Width * 4, colorSpace,
        kCGBitmapByteOrder32Big | kCGImageAlphaLast, provider, NULL, false, kCGRenderingIntentDefault);
    CGContextRef context = NSGraphicsContext.currentContext.CGContext;
    CGContextSetInterpolationQuality(context, kCGInterpolationNone);
    CGContextDrawImage(context, NSRectToCGRect(self.bounds), image);
    CGImageRelease(image);
    CGDataProviderRelease(provider);
    CGColorSpaceRelease(colorSpace);
}
- (void)step:(NSTimer *)timer {
    double now = CACurrentMediaTime();
    double delta = MIN(now - self.previousTime, 0.25);
    self.previousTime = now;
    uint32_t changed = heme_frame(self.state, delta, self.texels, self.texelCount, self.pixels, Width * Height);
    check_blood();
    if (changed) { self.needsDisplay = YES; self.frames++; }
    if (self.smoke && self.frames >= 30) {
        NSBitmapImageRep *snapshot = [self bitmapImageRepForCachingDisplayInRect:self.bounds];
        [self cacheDisplayInRect:self.bounds toBitmapImageRep:snapshot];
        size_t redPixels = 0;
        for (NSInteger y = 0; y < snapshot.pixelsHigh; y += 2) {
            for (NSInteger x = 0; x < snapshot.pixelsWide; x += 2) {
                NSColor *color = [[snapshot colorAtX:x y:y] colorUsingColorSpace:NSColorSpace.deviceRGBColorSpace];
                if (color.redComponent > 0.4 && color.redComponent > color.greenComponent * 1.3) redPixels++;
            }
        }
        if (redPixels < 100) { fprintf(stderr, "Native view contains no sprite\n"); exit(1); }
        printf("Native window smoke passed: %zu frames, %zu red samples in the drawn view\n", self.frames, redPixels);
        [timer invalidate];
        [NSApp terminate:nil];
    }
}
- (void)keyDown:(NSEvent *)event {
    NSString *key = event.charactersIgnoringModifiers.lowercaseString;
    if ([key isEqualToString:@" "]) {
        self.paused = !self.paused;
        heme_pause(self.state, self.paused);
        check_blood();
    } else if ([key isEqualToString:@"r"]) {
        heme_init(self.state);
        check_blood();
        free(self.texels);
        size_t count = 0;
        self.texels = load_sprite(self.state, &count);
        self.texelCount = count;
        self.paused = NO;
    } else if (event.keyCode == 53) {
        [self.window close];
    } else {
        [super keyDown:event];
    }
}
@end

@interface AppDelegate : NSObject <NSApplicationDelegate>
@end
@implementation AppDelegate
- (BOOL)applicationShouldTerminateAfterLastWindowClosed:(NSApplication *)sender {
    (void)sender;
    return YES;
}
@end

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
    free(texels);
    free(pixels);
    return passed ? 0 : 1;
}

void heme_host_run(uint64_t address) {
    if (HostRunning) return;
    ActiveState = address;
    if (SmokeEngine) { SmokeResult = smoke_engine(address); return; }
    HostRunning = true;
    [NSApplication sharedApplication];
    [NSApp setActivationPolicy:NSApplicationActivationPolicyRegular];
    AppDelegate *delegate = [AppDelegate new];
    NSApp.delegate = delegate;
    NSMenu *menu = [NSMenu new];
    NSMenuItem *appItem = [NSMenuItem new];
    [menu addItem:appItem];
    NSMenu *appMenu = [NSMenu new];
    [appMenu addItemWithTitle:@"Quit HEME" action:@selector(terminate:) keyEquivalent:@"q"];
    appItem.submenu = appMenu;
    NSApp.mainMenu = menu;
    SpriteView *view = [[SpriteView alloc] initWithFrame:NSMakeRect(0, 0, Width, Height)];
    if (!view) exit(1);
    view.smoke = SmokeWindow;
    NSWindow *window = [[NSWindow alloc] initWithContentRect:NSMakeRect(0, 0, Width, Height)
        styleMask:NSWindowStyleMaskTitled | NSWindowStyleMaskClosable | NSWindowStyleMaskMiniaturizable
        backing:NSBackingStoreBuffered defer:NO];
    window.title = HEME_WINDOW_TITLE;
    window.contentView = view;
    [window center];
    [window makeKeyAndOrderFront:nil];
    [window makeFirstResponder:view];
    [NSApp activateIgnoringOtherApps:YES];
    NSTimer *timer = [NSTimer scheduledTimerWithTimeInterval:1.0 / 60.0 target:view
        selector:@selector(step:) userInfo:nil repeats:YES];
    [NSApp run];
    [timer invalidate];
    HostRunning = false;
}

int main(int argc, const char *argv[]) {
    @autoreleasepool {
        blood_thread_enter();
        SmokeEngine = argc > 1 && strcmp(argv[1], "--smoke") == 0;
        SmokeWindow = argc > 1 && strcmp(argv[1], "--smoke-window") == 0;
        void *state = NULL;
        if (posix_memalign(&state, MAX(heme_state_align(), sizeof(void *)), heme_state_size())) return 1;
        heme_init((uint64_t)(uintptr_t)state);
        check_blood();
        free(state);
        blood_thread_leave();
        return SmokeResult;
    }
}
