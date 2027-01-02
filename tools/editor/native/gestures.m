#import <AppKit/AppKit.h>
#include <math.h>
#include <pthread.h>
#include <stdint.h>
#include <string.h>

typedef struct { float x, y, factor; } HemePinch;
static id monitor, resignObserver;
static NSMutableSet<NSNumber *> *heldKeys;
static pthread_mutex_t queue_lock = PTHREAD_MUTEX_INITIALIZER;
static HemePinch pending[64];
static uint64_t pending_count;

static void on_main(dispatch_block_t block) {
    if (NSThread.isMainThread) block();
    else dispatch_sync(dispatch_get_main_queue(), block);
}

// Modifier changes may arrive without a mouse move.
uint64_t heme_editor_gestures_control_pointer(float *xy, uint64_t count) {
    if (count < 2) return 0;
    __block BOOL valid = NO;
    on_main(^{
        NSWindow *window = NSApp.keyWindow;
        if (!window || !NSApp.active || window != NSApp.mainWindow) return;
        NSView *view = window.contentView;
        NSPoint p = [view convertPoint:window.mouseLocationOutsideOfEventStream fromView:nil];
        xy[0] = p.x;
        xy[1] = view.isFlipped ? p.y : NSHeight(view.bounds)-p.y;
        valid = YES;
    });
    return valid ? ((NSEvent.modifierFlags & NSEventModifierFlagControl) ? 3 : 1) : 0;
}

uint64_t heme_editor_gestures_held(uint64_t code) {
    @synchronized (heldKeys) { return code ? [heldKeys containsObject:@(code)] : heldKeys.count > 0; }
}

uint64_t heme_editor_gestures_start(void) {
    __block uint64_t installed = 0;
    on_main(^{
        if (monitor) { installed = 1; return; }
        heldKeys = [NSMutableSet set];
        resignObserver = [NSNotificationCenter.defaultCenter addObserverForName:NSWindowDidResignKeyNotification object:nil queue:nil usingBlock:^(NSNotification *note) {
            @synchronized (heldKeys) { [heldKeys removeAllObjects]; }
        }];
        monitor = [NSEvent addLocalMonitorForEventsMatchingMask:(NSEventMaskMagnify|NSEventMaskKeyDown|NSEventMaskKeyUp) handler:^NSEvent *(NSEvent *event) {
            if (event.type == NSEventTypeKeyDown || event.type == NSEventTypeKeyUp) {
                NSString *key = event.charactersIgnoringModifiers.lowercaseString;
                if (!key.length || event.isARepeat) return event;
                NSNumber *code = @([key characterAtIndex:0]);
                @synchronized (heldKeys) {
                    if (event.type == NSEventTypeKeyUp) [heldKeys removeObject:code];
                    else if (event.window == NSApp.mainWindow && !(event.modifierFlags & (NSEventModifierFlagCommand|NSEventModifierFlagOption|NSEventModifierFlagControl))) [heldKeys addObject:code];
                }
                return event;
            }
            if (!event.window || event.phase == NSEventPhaseCancelled) return event;
            NSView *view = event.window.contentView;
            NSPoint point = [view convertPoint:event.locationInWindow fromView:nil];
            float factor = 1.0 + event.magnification;
            if (!isfinite(factor) || factor <= 0.0) return nil;
            HemePinch pinch = {point.x, view.isFlipped ? point.y : NSHeight(view.bounds)-point.y, factor};
            pthread_mutex_lock(&queue_lock);
            if (pending_count < 64) pending[pending_count++] = pinch;
            else {
                pending[63].x = pinch.x;
                pending[63].y = pinch.y;
                pending[63].factor *= pinch.factor;
            }
            pthread_mutex_unlock(&queue_lock);
            return nil;
        }];
        installed = monitor != nil;
    });
    return installed;
}

uint64_t heme_editor_gestures_poll(HemePinch *out, uint64_t capacity) {
    pthread_mutex_lock(&queue_lock);
    uint64_t count = pending_count < capacity ? pending_count : capacity;
    memcpy(out, pending, count * sizeof(HemePinch));
    pending_count -= count;
    memmove(pending, pending+count, pending_count * sizeof(HemePinch));
    pthread_mutex_unlock(&queue_lock);
    return count;
}

void heme_editor_gestures_stop(void) {
    on_main(^{ if (monitor) { [NSNotificationCenter.defaultCenter removeObserver:resignObserver]; resignObserver = nil; [NSEvent removeMonitor:monitor]; monitor = nil; } });
    pthread_mutex_lock(&queue_lock);
    pending_count = 0;
    pthread_mutex_unlock(&queue_lock);
}

#import "tone.h"
void heme_editor_gestures_tone(uint64_t index, double frequency, double level) {
    heme_voice(index, frequency, level);
}

void heme_editor_gestures_effect(const float *pcm,uint64_t length) {
    heme_effect(pcm,length);
}

double heme_editor_gestures_density(void) { return MAX(1, NSApp.mainWindow.backingScaleFactor); }
