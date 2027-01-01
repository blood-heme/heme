#import <AppKit/AppKit.h>
#include <stdint.h>
#import <objc/runtime.h>

// Adapts Blood UI's public Menu wire format to AppKit. The original application,
// text-editing and window menu objects stay in place with their host callbacks.
static NSMutableArray<NSNumber *> *commands;
static NSArray<NSMenuItem *> *editItems;
static NSArray<NSMenuItem *> *viewItems;

static BOOL trackingContext;
static uint32_t contextCommand;
static void choose(id self, SEL action, NSMenuItem *item) {
    if (trackingContext) contextCommand = (uint32_t)item.tag;
    else [commands addObject:@(item.tag)];
}
static BOOL validate(id self, SEL action, NSMenuItem *item) { return [item.representedObject boolValue]; }
static id target;

static NSMenu *root_menu(NSString *title) {
    NSMenu *bar = NSApp.mainMenu;
    for (NSMenuItem *item in bar.itemArray) {
        if ([item.submenu.title isEqualToString:title]) return item.submenu;
    }
    NSMenuItem *item = [[NSMenuItem alloc] initWithTitle:title action:nil keyEquivalent:@""];
    item.submenu = [[NSMenu alloc] initWithTitle:title];
    NSInteger position = [title isEqualToString:@"File"] ? 1 : MAX(1, bar.numberOfItems-1);
    [bar insertItem:item atIndex:position];
    return item.submenu;
}

static uint64_t number(const uint8_t *wire, uint64_t *at, uint64_t bytes) {
    uint64_t value = 0;
    for (uint64_t i=0; i<bytes; i++) value |= (uint64_t)wire[(*at)++] << (8*i);
    return value;
}
static NSString *label(const uint8_t *wire, uint64_t length, uint64_t *at) {
    if (*at+2 > length) return nil;
    uint64_t size = number(wire, at, 2);
    if (*at+size > length) return nil;
    NSString *text = [[NSString alloc] initWithBytes:wire+*at length:size encoding:NSUTF8StringEncoding];
    *at += size;
    return text;
}

static BOOL fill_menu(const uint8_t *wire, uint64_t length, NSMenu *context) {
    if (!length || wire[0] != 1 || !NSApp.mainMenu) return 0;
    if (!target) {
        Class type = objc_getClass("HemeEditorMenuTarget");
        if (!type) {
            type = objc_allocateClassPair(NSObject.class, "HemeEditorMenuTarget", 0);
            class_addProtocol(type, @protocol(NSMenuItemValidation));
            class_addMethod(type, @selector(choose:), (IMP)choose, "v@:@");
            class_addMethod(type, @selector(validateMenuItem:), (IMP)validate, "B@:@");
            objc_registerClassPair(type);
        }
        target = [[type alloc] init];
        commands = [NSMutableArray new];
        editItems = [root_menu(@"Edit").itemArray copy];
        viewItems = [root_menu(@"View").itemArray copy];
    }
    NSMutableArray<NSMenu *> *stack = [NSMutableArray new];
    if (context) [stack addObject:context];
    uint64_t at = 1;
    while (at < length) {
        uint8_t tag = wire[at++];
        if (tag == 3) {
            NSString *title = label(wire, length, &at);
            if (!title) return 0;
            NSMenu *menu;
            if (stack.count == 0) {
                menu = root_menu(title);
                [menu removeAllItems];
                NSArray<NSMenuItem *> *base = [title isEqualToString:@"Edit"] ? editItems : [title isEqualToString:@"View"] ? viewItems : nil;
                for (NSMenuItem *item in base) [menu addItem:item];
                if (base.count) [menu addItem:NSMenuItem.separatorItem];
            } else {
                NSMenuItem *item = [[NSMenuItem alloc] initWithTitle:title action:nil keyEquivalent:@""];
                menu = [[NSMenu alloc] initWithTitle:title];
                item.submenu = menu;
                [stack.lastObject addItem:item];
            }
            [stack addObject:menu];
        } else if (tag == 4) {
            if (stack.count <= (context ? 1 : 0)) return 0;
            [stack removeLastObject];
        } else if (tag == 2) {
            if (!stack.count) return 0;
            [stack.lastObject addItem:NSMenuItem.separatorItem];
        } else if (tag == 1) {
            if (!stack.count || at+5 > length) return 0;
            uint8_t flags = wire[at++];
            uint32_t command = (uint32_t)number(wire, &at, 4);
            NSString *title = label(wire, length, &at);
            if (!title) return 0;
            NSString *key = @"";
            NSEventModifierFlags modifiers = 0;
            if (flags & 4) {
                if (at+6 > length) return 0;
                uint32_t scalar = (uint32_t)number(wire, &at, 4);
                uint16_t mods = (uint16_t)number(wire, &at, 2);
                key = [[NSString alloc] initWithBytes:&scalar length:4 encoding:NSUTF32LittleEndianStringEncoding] ?: @"";
                if (mods & 1) modifiers |= NSEventModifierFlagShift;
                if (mods & 2) modifiers |= NSEventModifierFlagOption;
                if (mods & 4) modifiers |= NSEventModifierFlagControl;
                if (mods & 8) modifiers |= NSEventModifierFlagCommand;
            }
            NSMenuItem *item = [[NSMenuItem alloc] initWithTitle:title action:@selector(choose:) keyEquivalent:key];
            item.target = target;
            item.tag = command;
            item.representedObject = @((flags & 1) != 0);
            item.enabled = (flags & 1) != 0;
            item.state = (flags & 2) ? NSControlStateValueOn : NSControlStateValueOff;
            item.keyEquivalentModifierMask = modifiers;
            [stack.lastObject addItem:item];
        } else return 0;
    }
    return stack.count == (context ? 1 : 0);
}

uint32_t heme_editor_menu_poll(void) {
    if (!commands.count) return 0;
    uint32_t command = commands.firstObject.unsignedIntValue;
    [commands removeObjectAtIndex:0];
    return command;
}

uint64_t heme_editor_menu_install(const uint8_t *wire, uint64_t length) { return fill_menu(wire, length, nil); }

uint32_t heme_editor_menu_popup(const uint8_t *wire, uint64_t length, float x, float y) {
    NSMenu *menu = [[NSMenu alloc] initWithTitle:@""];
    if (!fill_menu(wire, length, menu)) return 0;
    NSWindow *window = NSApp.keyWindow;
    if (!window) {
        for (NSWindow *candidate in NSApp.orderedWindows) {
            if (candidate.isVisible && candidate.contentView) { window = candidate; break; }
        }
    }
    NSView *view = window.contentView;
    if (!view) return 0;
    NSPoint point = NSMakePoint(x, view.isFlipped ? y : NSHeight(view.bounds)-y);
    contextCommand = 0;
    trackingContext = YES;
    [menu popUpMenuPositioningItem:nil atLocation:point inView:view];
    trackingContext = NO;
    return contextCommand;
}
