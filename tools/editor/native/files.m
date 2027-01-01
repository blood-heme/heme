#import <AppKit/AppKit.h>
#include <stdint.h>
#include <string.h>

uint64_t heme_editor_files_open_png(uint8_t *out, uint64_t capacity) {
    __block uint64_t length = 0;
    void (^choose)(void) = ^{
        NSOpenPanel *panel = [NSOpenPanel openPanel];
        panel.title = @"Open Texture";
        panel.allowedFileTypes = @[@"png"];
        panel.canChooseDirectories = NO;
        panel.allowsMultipleSelection = NO;
        if ([panel runModal] != NSModalResponseOK) return;
        NSData *path = [panel.URL.path dataUsingEncoding:NSUTF8StringEncoding];
        if (path.length == 0 || path.length > capacity) return;
        memcpy(out, path.bytes, path.length);
        length = path.length;
    };
    if (NSThread.isMainThread) choose();
    else dispatch_sync(dispatch_get_main_queue(), choose);
    return length;
}

uint64_t heme_editor_files_open_module(uint8_t *out, uint64_t capacity) {
    __block uint64_t length = 0;
    void (^choose)(void) = ^{
        NSOpenPanel *panel = [NSOpenPanel openPanel];
        panel.title = @"Add HEME Module";
        panel.allowedFileTypes = @[@"hemod"];
        panel.canChooseDirectories = NO;
        panel.allowsMultipleSelection = NO;
        if ([panel runModal] != NSModalResponseOK) return;
        NSData *path = [panel.URL.path dataUsingEncoding:NSUTF8StringEncoding];
        if (path.length == 0 || path.length > capacity) return;
        memcpy(out, path.bytes, path.length);
        length = path.length;
    };
    if (NSThread.isMainThread) choose();
    else dispatch_sync(dispatch_get_main_queue(), choose);
    return length;
}

uint64_t heme_editor_files_open_project(uint8_t *out, uint64_t capacity) {
    NSOpenPanel *panel = [NSOpenPanel openPanel];
    panel.title = @"Open HEME Project";
    panel.allowedFileTypes = @[@"heme"];
    panel.canChooseDirectories = YES;
    panel.allowsMultipleSelection = NO;
    if ([panel runModal] != NSModalResponseOK) return 0;
    NSData *path = [panel.URL.path dataUsingEncoding:NSUTF8StringEncoding];
    if (path.length == 0 || path.length > capacity) return 0;
    memcpy(out, path.bytes, path.length);
    return path.length;
}

uint64_t heme_editor_files_save_project(const uint8_t *suggested, uint64_t length, uint8_t *out, uint64_t capacity) {
    NSSavePanel *panel = [NSSavePanel savePanel];
    panel.title = @"Create HEME Project Folder";
    NSString *name = [[NSString alloc] initWithBytes:suggested length:length encoding:NSUTF8StringEncoding];
    panel.nameFieldStringValue = name.lastPathComponent ?: @"Untitled";
    if (name.isAbsolutePath) panel.directoryURL = [NSURL fileURLWithPath:name.stringByDeletingLastPathComponent];
    if ([panel runModal] != NSModalResponseOK) return 0;
    NSData *path = [panel.URL.path dataUsingEncoding:NSUTF8StringEncoding];
    if (path.length == 0 || path.length > capacity) return 0;
    memcpy(out, path.bytes, path.length);
    return path.length;
}

uint32_t heme_editor_files_unsaved(void) {
    NSAlert *alert = [NSAlert new];
    alert.messageText = @"Save changes to this project?";
    alert.informativeText = @"Your changes will be lost if you discard them.";
    [alert addButtonWithTitle:@"Save"];
    [alert addButtonWithTitle:@"Cancel"];
    [alert addButtonWithTitle:@"Discard"];
    NSModalResponse response = [alert runModal];
    return response == NSAlertFirstButtonReturn ? 1 : response == NSAlertThirdButtonReturn ? 2 : 0;
}

extern NSDictionary *heme_metal_compile(NSString *);
static NSData *shaderResult;

static uint64_t editSource(const uint8_t *bytes, uint64_t length, NSString *hint) {
    void (^edit)(void) = ^{
        shaderResult = nil;
        NSAlert *panel = [NSAlert new];
        panel.messageText = hint ? @"Edit script" : @"Edit WGSL shader";
        panel.informativeText = hint ?: @"Link a material input to Timer.Elapsed for animation. Sample textures with sampleSlot(1u, fract(uv * 2.0)). Add f32, vec2f, vec3f or vec4f arguments for material inputs.";
        [panel addButtonWithTitle:@"Apply"];
        [panel addButtonWithTitle:@"Cancel"];
        NSScrollView *scroll = [[NSScrollView alloc] initWithFrame:NSMakeRect(0,0,660,360)];
        scroll.hasVerticalScroller = YES;
        NSTextView *text = [[NSTextView alloc] initWithFrame:NSMakeRect(0,0,640,360)];
        text.richText = NO;
        text.font = [NSFont monospacedSystemFontOfSize:14 weight:NSFontWeightRegular];
        text.automaticQuoteSubstitutionEnabled = NO;
        text.automaticDashSubstitutionEnabled = NO;
        text.automaticTextReplacementEnabled = NO;
        text.automaticSpellingCorrectionEnabled = NO;
        text.textContainerInset = NSMakeSize(10,10);
        text.allowsUndo = YES;
        text.string = [[NSString alloc] initWithBytes:bytes length:length encoding:NSUTF8StringEncoding];
        scroll.documentView = text;
        panel.accessoryView = scroll;
        panel.window.initialFirstResponder = text;
        while (panel.runModal == NSAlertFirstButtonReturn) {
            if (hint) {
                shaderResult = [text.string dataUsingEncoding:NSUTF8StringEncoding];
                if (shaderResult.length) break;
                panel.informativeText = @"Enter script source before applying.";
                continue;
            }
            NSMutableDictionary *result = [heme_metal_compile(text.string) mutableCopy];
            if (!result || result[@"error"]) {
                panel.informativeText = result[@"error"] ?: @"Shader compilation failed";
                continue;
            }
            [result removeObjectForKey:@"metal"];
            shaderResult = [NSJSONSerialization dataWithJSONObject:result options:0 error:nil];
            break;
        }
    };
    if (NSThread.isMainThread) edit(); else dispatch_sync(dispatch_get_main_queue(),edit);
    return shaderResult.length;
}

uint64_t heme_editor_files_shader(const uint8_t *bytes, uint64_t length) {
    return editSource(bytes, length, nil);
}

uint64_t heme_editor_files_script(const uint8_t *bytes, uint64_t length, const uint8_t *hint, uint64_t size) {
    return editSource(bytes, length, [[NSString alloc] initWithBytes:hint length:size encoding:NSUTF8StringEncoding]);
}

uint64_t heme_editor_files_shader_result(uint8_t *out, uint64_t capacity) {
    if (capacity != shaderResult.length) return 0;
    memcpy(out, shaderResult.bytes, capacity);
    shaderResult = nil;
    return capacity;
}

// Keep compilation outside AppKit's event loop. Poll the child from the editor
// thread so the task, log and output path always refer to the same request.
static NSTask *buildTask;
static NSString *buildOutput;
static NSFileHandle *buildLog;
static BOOL runAfterBuild;
uint32_t heme_editor_files_build(const uint8_t *path, uint64_t n, const uint8_t *mode, uint64_t length) {
    @autoreleasepool {
        if (buildTask.running) return 0;
        NSString *folder = [[NSString alloc] initWithBytes:path length:n encoding:NSUTF8StringEncoding];
        NSString *target = [[NSString alloc] initWithBytes:mode length:length encoding:NSUTF8StringEncoding];
        BOOL sdk = [target isEqual:@"sdk"];
        NSString *output = sdk ? [NSHomeDirectory() stringByAppendingPathComponent:@"Library/Caches/HEME/SDK"]
                               : [folder stringByAppendingPathComponent:@"build/project.heme/build"];
        if ([target isEqual:@"output"]) {
            return [NSWorkspace.sharedWorkspace openURL:[NSURL fileURLWithPath:output]] ? 2 : 0;
        }
        NSString *root = [NSString stringWithContentsOfFile:[NSBundle.mainBundle pathForResource:@"BuilderRoot" ofType:nil]
            encoding:NSUTF8StringEncoding error:nil];
        BOOL scripts = [target isEqual:@"scripts"];
        NSString *blood = [NSBundle.mainBundle.resourcePath stringByAppendingPathComponent:@"Blood"];
        if ((!scripts && !sdk && !root.length) || !folder.length) return 0;
        if (scripts) {
            NSAlert *alert = [NSAlert new];
            alert.messageText = @"Enable native Blood scripts?";
            alert.informativeText = @"All Blood scripts in this project will run with the editor’s permissions. Only continue if you trust the source. The current scene will restart.";
            [alert addButtonWithTitle:@"Cancel"];
            [alert addButtonWithTitle:@"Compile & Enable"];
            if ([alert runModal] != NSAlertSecondButtonReturn) return 2;
        }
        NSFileManager *fs = NSFileManager.defaultManager;
        if (![fs createDirectoryAtPath:output withIntermediateDirectories:YES attributes:nil error:nil]) return 0;
        NSString *log = [output stringByAppendingPathComponent:@"build.log"];
        if (![fs createFileAtPath:log contents:nil attributes:nil]) return 0;
        buildLog = [NSFileHandle fileHandleForWritingAtPath:log];
        if (!buildLog) return 0;
        buildOutput = output;
        runAfterBuild = [target isEqual:@"run"];
        buildTask = [NSTask new];
        if (scripts || sdk) {
            buildTask.executableURL = [NSBundle.mainBundle URLForAuxiliaryExecutable:@"HEMEBuilder"];
            buildTask.currentDirectoryURL = [NSURL fileURLWithPath:blood];
            buildTask.arguments = @[sdk ? @"install-sdk" : @"shared-scripts",folder];
        } else {
            buildTask.executableURL = [NSURL fileURLWithPath:[root stringByAppendingPathComponent:@"heme"]];
            buildTask.currentDirectoryURL = [NSURL fileURLWithPath:root];
            buildTask.arguments = @[@"build",folder,runAfterBuild ? @"desktop" : target];
        }
        NSMutableDictionary *env = [NSProcessInfo.processInfo.environment mutableCopy];
        env[@"PATH"] = [NSString stringWithFormat:@"%@:/opt/homebrew/bin:/usr/local/bin:%@",blood,env[@"PATH"]];
        [env removeObjectForKey:@"BLOOD_HOME"];
        buildTask.environment = env;
        buildTask.standardOutput = buildLog;
        buildTask.standardError = buildLog;
        if ([buildTask launchAndReturnError:nil]) return 1;
        [buildLog closeFile]; buildTask = nil; buildLog = nil;
        return 0;
    }
}
uint32_t heme_editor_files_build_result(uint8_t *out, uint64_t capacity) {
    @autoreleasepool {
        if (!buildTask || buildTask.running) return 0;
        BOOL ok = buildTask.terminationStatus == 0;
        [buildLog closeFile]; buildLog = nil; buildTask = nil;
        if (ok && runAfterBuild) {
            NSString *app = [buildOutput stringByAppendingPathComponent:@"desktop/scene_player.app"];
            ok = [NSWorkspace.sharedWorkspace openURL:[NSURL fileURLWithPath:app]];
        }
        if (ok) return 1;
        NSString *log = [buildOutput stringByAppendingPathComponent:@"build.log"];
        NSString *text = [NSString stringWithContentsOfFile:log encoding:NSUTF8StringEncoding error:nil];
        NSString *reason = [text stringByTrimmingCharactersInSet:NSCharacterSet.whitespaceAndNewlineCharacterSet];
        NSString *line = [reason componentsSeparatedByString:@"\n"].lastObject;
        for (NSString *detail in [reason componentsSeparatedByString:@"\n"]) {
            if ([detail containsString:@"rejected"] || [detail containsString:@"error:"]) { line = detail; break; }
        }
        NSString *message = [NSString stringWithFormat:@"Build failed. %@ See %@",line ?: @"",log];
        NSData *data = [message dataUsingEncoding:NSUTF8StringEncoding];
        size_t size = MIN(capacity,data.length);
        memcpy(out,data.bytes,size);
        return (uint32_t)size+1;
    }
}
